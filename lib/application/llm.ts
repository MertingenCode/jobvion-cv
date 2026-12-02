import "server-only";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { serviceSupabase } from "@/lib/supabase/admin";

const numeric = z.coerce.number().positive().max(10000);
export const llmConfig = () => z.strictObject({
  url:z.url().refine((v)=>v.startsWith("https://")), key:z.string().min(1), model:z.string().min(1).max(100),
  input:numeric, output:numeric, cap:z.coerce.number().int().positive().max(2_000_000_000),
}).safeParse({url:process.env.LLM_BASE_URL,key:process.env.LLM_API_KEY,model:process.env.LLM_MODEL,
  input:process.env.LLM_INPUT_USD_PER_MILLION,output:process.env.LLM_OUTPUT_USD_PER_MILLION,cap:process.env.LLM_DAILY_CAP_MICRO_USD});

const usageSchema = z.object({ prompt_tokens:z.number().int().nonnegative(), completion_tokens:z.number().int().nonnegative() });
const chatResponse = z.object({
  choices:z.array(z.object({message:z.object({content:z.string().max(250000)}),finish_reason:z.literal("stop")})).min(1),
  usage:usageSchema,
});
export class BudgetLimit extends Error {}
export class LanguageModelOutputError extends Error {}

export async function jsonCompletion<T>(user: string, step: string, prompt: string, untrusted: unknown, output: z.ZodType<T>, run?: string, images: string[] = [], options?: { maxTokens?: number; timeoutMs?: number }) {
  const config=llmConfig();
  if(!config.success) throw new Error("Language model unavailable.");
  const {url,key,model,input,output:rate,cap}=config.data;
  const db=serviceSupabase();
  const payload=JSON.stringify(untrusted);
  const maxTokens=options?.maxTokens ?? (images.length ? 4000 : 1200);
  const content = images.length ? [
    {type:"text",text:payload},
    ...images.map((image) => ({type:"image_url",image_url:{url:image}})),
  ] : payload;
  const isDeepSeek = new URL(url).hostname === "api.deepseek.com";
  const request={model,max_tokens:maxTokens,response_format:{type:"json_object"},
    ...(isDeepSeek ? { thinking: { type: "disabled" } } : {}),messages:[
    {role:"system",content:prompt},{role:"user",content},
  ]};
  const visionTokens = images.length * (isDeepSeek ? 1024 : 48_000);
  const reserve=Math.ceil((Buffer.byteLength(payload+prompt,"utf8")+768+visionTokens)*input+maxTokens*rate);
  for(let attempt=0;attempt<2;attempt++) {
    const reservationId = randomUUID();
    const budget=await db.rpc("reserve_generation_budget",{p_id:reservationId,p_units:reserve,p_limit:cap});
    if (budget.error) throw new Error("Language model budget could not be checked.");
    if(budget.data!==true) {
      if(budget.data===false) console.warn("[jobvion] LLM daily budget reached");
      throw new BudgetLimit();
    }
    const start=Date.now();
    let usage:z.infer<typeof chatResponse>["usage"]|undefined;
    let unbilled = false;
    let succeeded=false;
    try {
      const response=await fetch(new URL(url.replace(/\/$/,"")+"/chat/completions"),{
        method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
        signal:AbortSignal.timeout(options?.timeoutMs ?? (images.length ? 22_000 : 12_000)),redirect:"error",cache:"no-store",body:JSON.stringify(request),
      });
      if(!response.ok) {
        unbilled = [400, 401, 403, 404, 422, 429].includes(response.status);
        throw new Error("Provider response failed.");
      }
      const payload: unknown = await response.json();
      if (payload && typeof payload === "object" && "usage" in payload) usage = usageSchema.safeParse(payload.usage).data;
      const data=chatResponse.parse(payload);
      usage=data.usage;
      if(usage.prompt_tokens*input+usage.completion_tokens*rate>reserve) {
        console.warn("[jobvion] LLM usage exceeded the configured reserve");
        throw new Error("Provider usage exceeded reservation.");
      }
      const value=output.parse(JSON.parse(data.choices[0].message.content));
      succeeded=true;
      return value;
    } catch (error) {
      const invalidOutput = error instanceof z.ZodError || error instanceof SyntaxError;
      if (attempt === 0 && invalidOutput) {
        const issues = error instanceof z.ZodError
          ? error.issues.map(({ path, code, message }) => ({
            field: path.join("."), code,
            correction: message.slice(0, 300),
          })).slice(0, 20)
          : [{ field: "", code: "invalid_json" }];
        request.messages.push({ role: "system", content: "The previous response could not be validated. Correct these schema issues using the original supplied facts and output shape. Return a complete corrected JSON object. Validation details: " + JSON.stringify(issues) });
      }
      if (attempt === 1) {
        console.warn("[jobvion] LLM request failed", {
          step, reason: invalidOutput ? "invalid-output" : "provider-request",
          ...(error instanceof z.ZodError ? { fields: error.issues.map(({ path, code }) => ({ path: path.join("."), code })) } : {}),
        });
        if (invalidOutput) throw new LanguageModelOutputError();
        throw new Error("Language model request failed.");
      }
    } finally {
      if (usage || unbilled) {
        const settled = await db.rpc("settle_generation_budget", {
          p_id: reservationId, p_used: usage ? Math.ceil(usage.prompt_tokens*input+usage.completion_tokens*rate) : 0,
        });
        if (settled.error) console.warn("[jobvion] LLM usage settlement pending");
      }
      const {error}=await db.from("llm_calls").insert({
        user_id:user,run_id:run??null,step,provider:"openai-compatible",model,succeeded,duration_ms:Date.now()-start,
        input_tokens:usage?.prompt_tokens??null,output_tokens:usage?.completion_tokens??null,
        cost_usd:usage?(usage.prompt_tokens*input+usage.completion_tokens*rate)/1_000_000:null,
      });
      if(error) console.warn("[jobvion] LLM usage log could not be recorded");
    }
  }
  throw new Error("Language model request failed.");
}
