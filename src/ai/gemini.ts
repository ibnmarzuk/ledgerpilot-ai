/**
 * Gemini provider (server-side only — never import from a client component).
 *
 * The API key is read from process.env on the server and sent in a header. It is
 * never serialised into any response.
 */

const API_ROOT = "https://generativelanguage.googleapis.com/v1beta/models";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL || "gemini-2.5-flash";
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

interface GenerateOptions {
  system?: string;
  parts: GeminiPart[];
  json?: boolean;
  temperature?: number;
  signal?: AbortSignal;
}

export class GeminiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export async function generate({ system, parts, json, temperature = 0.2, signal }: GenerateOptions): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not configured");

  const res = await fetch(`${API_ROOT}/${geminiModel()}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature,
        ...(json ? { responseMimeType: "application/json" } : {}),
      },
    }),
    signal,
  });

  if (!res.ok) {
    // Do not echo upstream bodies verbatim; they can contain request details.
    // Log only the status and Google's short error code so failures can be diagnosed.
    let code = "";
    try {
      const body = (await res.json()) as { error?: { status?: string } };
      code = body.error?.status ?? "";
    } catch {
      /* ignore unreadable body */
    }
    console.error(`[gemini] request failed: HTTP ${res.status} ${code} (model ${geminiModel()})`);
    throw new GeminiError(`Gemini request failed (${res.status})`, res.status);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) throw new GeminiError("Gemini returned an empty response");
  return text;
}
