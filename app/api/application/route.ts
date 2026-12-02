import { z } from "zod";
import { cvSession, fetchSavedCv } from "@/lib/cv/data";
import { cvError,cvJson,cvSameOrigin,readCvJson } from "@/lib/cv/http";
import { cvLocale,profileSchema } from "@/lib/cv/model";
import { serviceSupabase } from "@/lib/supabase/admin";
import { readEnv } from "@/lib/env";
import { allowAuthAttempt } from "@/lib/auth/rate-limit";
import { displayDraft,groundedReportSchema,reportMatches,reportSchema,stripContact } from "@/lib/application/model";
import { analysisPrompt } from "@/lib/application/prompts";
import { writeApplication } from "@/lib/application/writing";
import { matchCandidate } from "@/lib/application/matching";
import { BudgetLimit,jsonCompletion,LanguageModelOutputError,llmConfig } from "@/lib/application/llm";
import { readApplication } from "@/lib/application/data";

const mutations=z.discriminatedUnion("operation",[
  z.strictObject({operation:z.literal("analyze"),text:z.string().trim().min(80).max(16000),profile:profileSchema.optional(),cvId:z.uuid().optional()}),
  z.strictObject({operation:z.literal("generate"),id:z.uuid(),request:z.uuid(),language:cvLocale,regenerate:z.boolean(),focus:z.enum(["application","letter"]).default("application")}),
  z.strictObject({operation:z.literal("edit"),id:z.uuid(),cover:z.string().trim().min(1).max(8000)}),
  z.strictObject({operation:z.literal("delete"),id:z.uuid()}),
]);

export async function GET(request: Request) {
  const session = await cvSession();
  if (!session) return cvError("unauthorized", 401);
  if (!readEnv().SUPABASE_SERVICE_ROLE_KEY) return cvError("unavailable", 503);
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return cvError("invalid", 400);
  const saved = await readApplication(session, id.data);
  if (saved.error) return cvError(saved.error, saved.error === "notFound" ? 404 : 503);
  return cvJson(saved.data);
}

export async function POST(request:Request) {
  if(!cvSameOrigin(request))return cvError("unauthorized",403);
  const session=await cvSession();
  if(!session)return cvError("unauthorized",401);
  const op=mutations.safeParse(await readCvJson(request));
  if(!op.success)return cvError("invalid",400);
  if(!readEnv().SUPABASE_SERVICE_ROLE_KEY)return cvError("unavailable",503);
  if(!await allowAuthAttempt("application",session.id))return cvError("limited",429);
  const db=serviceSupabase(), input=op.data;
  try {
    if (input.operation === "delete") {
      const result = await db.rpc("delete_application", { p_user: session.id, p_job: input.id });
      if (result.error) return cvError("unavailable", 503);
      if (result.data === "running") return cvError("running", 409);
      if (result.data === "notFound") return cvError("notFound", 404);
      if (result.data !== "deleted") return cvError("unavailable", 503);
      return cvJson({ deleted: true });
    }
    if(input.operation==="analyze") {
      if(!llmConfig().success)return cvError("unavailable",503);
      if (input.profile && input.cvId) return cvError("invalid", 400);
      const source = input.profile ?? (input.cvId
        ? (await fetchSavedCv(session, input.cvId))?.profile_snapshot
        : (await session.db.from("profiles").select("data").eq("user_id",session.id).maybeSingle()).data?.data);
      const p=profileSchema.safeParse(source);
      if(!p.success||!p.data.name)return cvError("profileRequired",409);
      const sanitized=stripContact(input.text,p.data);
      const extracted=await jsonCompletion(session.id,"analysis",analysisPrompt,{document:sanitized},groundedReportSchema(sanitized),
        undefined, [], { maxTokens: 3500, timeoutMs: 25000 });
      const report = await matchCandidate(session.id, p.data, extracted);

      const inserted=await db.from("job_matches").insert({user_id:session.id,profile:p.data,report}).select("id").single();
      if(inserted.error)return cvError("unavailable",503);
      return cvJson({id:inserted.data.id,report,matches:reportMatches(report,p.data)});
    }
    const stored=await db.from("job_matches").select("profile,report").eq("id",input.id).eq("user_id",session.id).maybeSingle();
    if(!stored.data)return cvError("notFound",404);
    if(input.operation==="edit") {
      const result=await db.rpc("edit_application_letter",{p_user:session.id,p_job:input.id,p_cover:input.cover});
      return result.data===true?cvJson({saved:true}):cvError("conflict",409);
    }
    if(!llmConfig().success)return cvError("unavailable",503);
    const profile=profileSchema.parse(stored.data.profile), report=reportSchema.parse(stored.data.report);
    const started=await db.rpc("start_application",{p_user:session.id,p_job:input.id,p_request:input.request,p_regenerate:input.regenerate});
    if(started.error)return cvError("unavailable",503);
    const state=z.object({state:z.enum(["started","running","succeeded","failed","conflict","notFound","noCredits","regenerationLimit"]),
      run:z.uuid().optional(),output:z.unknown().optional()}).parse(started.data);
    if(state.state==="succeeded")return cvJson(displayDraft(state.output, report, profile));
    if (state.state === "failed") return cvError("generationFailed", 503);
    if(state.state!=="started")return cvError(state.state,state.state==="noCredits"?402:409);
    const finish=(value:unknown)=>db.rpc("finish_application",{p_user:session.id,p_job:input.id,p_request:input.request,p_output:value});
    try {
      const result = await writeApplication(session.id, profile, report, input.language, input.focus, state.run);
      if((await finish(result)).error)throw new Error("Application could not be persisted");
      return cvJson(result);
    }catch(error){
      if((await finish(null)).error)console.warn("[jobvion] Application reversal pending maintenance");
      return cvError(error instanceof BudgetLimit?"budget":"generationFailed",503);
    }
  } catch (error) {
    if (input.operation === "analyze" && error instanceof LanguageModelOutputError) return cvError("reportUnreadable",422);
    return cvError(error instanceof BudgetLimit?"budget":"unavailable",503);
  }
}
