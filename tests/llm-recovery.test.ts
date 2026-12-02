import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { jsonCompletion, LanguageModelOutputError } from "@/lib/application/llm";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ serviceSupabase: () => ({ rpc: mocks.rpc, from: () => ({ insert: mocks.insert }) }) }));
const response = (content: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 20 } }), { status: 200 });
function setup() {
  vi.stubEnv("LLM_BASE_URL", "https://example.test/v1"); vi.stubEnv("LLM_API_KEY", "synthetic"); vi.stubEnv("LLM_MODEL", "synthetic");
  vi.stubEnv("LLM_INPUT_USD_PER_MILLION", "0.1"); vi.stubEnv("LLM_OUTPUT_USD_PER_MILLION", "0.5"); vi.stubEnv("LLM_DAILY_CAP_MICRO_USD", "100000");
  mocks.rpc.mockResolvedValue({ data: true, error: null }); mocks.insert.mockResolvedValue({ error: null });
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe("LLM validation recovery and budget settlement", () => {
  it("sends actionable validation feedback and settles both attempts to actual billed usage", async () => {
    setup();
    const fetcher = vi.fn().mockResolvedValueOnce(response({ value: "wrong" })).mockResolvedValueOnce(response({ value: "correct" }));
    vi.stubGlobal("fetch", fetcher);
    const output = z.object({ value: z.string().refine(value => value === "correct", "Preserve every source id.") });
    expect(await jsonCompletion("synthetic-user", "tailoring", "JSON only", {}, output)).toEqual({ value: "correct" });
    const retry = JSON.parse(fetcher.mock.calls[1][1].body);
    expect(retry.messages.at(-1).content).toContain("Preserve every source id.");
    const settlements = mocks.rpc.mock.calls.filter(([name]) => name === "settle_generation_budget");
    expect(settlements).toHaveLength(2);
    expect(settlements.map(([, args]) => args.p_used)).toEqual([20, 20]);
    expect(settlements[0][1].p_id).not.toBe(settlements[1][1].p_id);
  });
  it("settles known usage even when output cannot be validated", async () => {
    setup(); vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => response({ value: 1 })));
    await expect(jsonCompletion("synthetic-user", "cv-import", "JSON only", {}, z.object({ value: z.string() }))).rejects.toBeInstanceOf(LanguageModelOutputError);
    expect(mocks.rpc.mock.calls.filter(([name]) => name === "settle_generation_budget")).toHaveLength(2);
    vi.mocked(console.warn).mockRestore();
  });
  it("tells the retry which field length limit failed", async () => {
    setup();
    const fetcher = vi.fn().mockResolvedValueOnce(response({ value: "too long" })).mockResolvedValueOnce(response({ value: "ok" }));
    vi.stubGlobal("fetch", fetcher);
    await jsonCompletion("synthetic-user", "tailoring", "JSON only", {}, z.object({value:z.string().max(2)}));
    expect(JSON.parse(fetcher.mock.calls[1][1].body).messages.at(-1).content).toContain("<=2");
  });
});
