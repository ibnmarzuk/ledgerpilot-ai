import { NextResponse } from "next/server";
import { generate, geminiModel, isGeminiConfigured } from "@/ai/gemini";
import { AGENT_SYSTEM_PROMPT, buildAgentUserPrompt } from "@/ai/prompts";
import { guardAi } from "@/server/ai-guard";
import { agentRequestSchema } from "@/validation/schemas";

export const dynamic = "force-dynamic";

/**
 * Optional AI narration for the Finance Agent.
 *
 * The client computes the answer deterministically and sends only the resulting
 * FACTS. Gemini may re-phrase them; it cannot read or change workspace data.
 * With no GEMINI_API_KEY this endpoint reports `mode: "demo"` and calls nothing.
 */
export async function POST(request: Request) {
  const limited = await guardAi(request, "agent", 20, 10 * 60_000);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = agentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json({ mode: "demo", text: null, model: null });
  }

  try {
    const text = await generate({
      system: AGENT_SYSTEM_PROMPT,
      parts: [{ text: buildAgentUserPrompt(parsed.data.question, parsed.data.facts) }],
      signal: AbortSignal.timeout(20_000),
    });
    return NextResponse.json({ mode: "gemini", text, model: geminiModel() });
  } catch {
    // Fail soft: the client still shows the deterministic answer.
    return NextResponse.json({ mode: "error", text: null, model: geminiModel() }, { status: 502 });
  }
}
