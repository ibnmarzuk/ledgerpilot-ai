import { NextResponse } from "next/server";
import { generate, geminiModel, isGeminiConfigured } from "@/ai/gemini";
import { EXTRACTION_SYSTEM_PROMPT } from "@/ai/prompts";
import { guardAi } from "@/server/ai-guard";
import { extractedReceiptSchema } from "@/validation/schemas";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "application/pdf"]);

/**
 * Receipt extraction. The result is a DRAFT for human review — it never creates a
 * payment or a match by itself. Without GEMINI_API_KEY nothing is extracted and the
 * response says so.
 */
export async function POST(request: Request) {
  const limited = await guardAi(request, "receipt", 8, 10 * 60_000);
  if (limited) return limited;

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { mode: "unavailable", extracted: null, message: "AI extraction is not configured (no GEMINI_API_KEY). Enter the payment details manually." },
      { status: 200 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "Unsupported file type. Use PNG, JPEG, WebP or PDF." }, { status: 415 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "File is too large (4 MB max)." }, { status: 413 });

  try {
    const data = Buffer.from(await file.arrayBuffer()).toString("base64");
    const raw = await generate({
      system: EXTRACTION_SYSTEM_PROMPT,
      parts: [{ text: "Extract the payment details from this document." }, { inlineData: { mimeType: file.type, data } }],
      json: true,
      temperature: 0,
      signal: AbortSignal.timeout(30_000),
    });
    const parsed = extractedReceiptSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return NextResponse.json({ mode: "error", extracted: null, message: "The model returned an unreadable result. Enter the details manually." }, { status: 502 });
    }
    return NextResponse.json({ mode: "gemini", model: geminiModel(), extracted: parsed.data, message: "Draft extracted by AI — review every field before saving." });
  } catch {
    return NextResponse.json({ mode: "error", extracted: null, message: "Extraction failed. Enter the details manually." }, { status: 502 });
  }
}
