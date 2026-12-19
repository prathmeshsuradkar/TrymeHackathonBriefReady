import { extractText } from "unpdf";
import { redactSensitivePII, sanitizeRequestInput } from "@/lib/security/redact";

export type IngestSourceType = "text" | "pdf" | "audio";

export interface ExtractedDocumentResult {
  text: string;
  filename: string;
  source_type: IngestSourceType;
  provider: "utf8" | "unpdf" | "gemini_multimodal";
  pages?: number;
  redactions_count: number;
}

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

const AUDIO_MIME_BY_EXT: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
};

function getLowerExt(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

async function extractWithGeminiMultimodal(params: {
  buffer: Buffer;
  mimeType: string;
  instruction: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("your-google-ai-studio")) {
    throw new Error(
      "GEMINI_API_KEY is required to transcribe audio or scanned PDFs."
    );
  }

  const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: params.instruction },
              {
                inlineData: {
                  mimeType: params.mimeType,
                  data: params.buffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 4096,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Gemini multimodal extraction failed (HTTP ${res.status}).`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) {
      throw new Error("Gemini returned an empty transcription.");
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function extractDocumentForBrief(params: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<ExtractedDocumentResult> {
  const { filename, mimeType, buffer } = params;
  if (buffer.byteLength === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (buffer.byteLength > MAX_BYTES) {
    throw new Error("File exceeds the 10 MB upload limit.");
  }

  const ext = getLowerExt(filename);
  const normalizedMime = (mimeType || "").toLowerCase();

  let rawText = "";
  let sourceType: IngestSourceType = "text";
  let provider: ExtractedDocumentResult["provider"] = "utf8";
  let pages: number | undefined;

  if (
    ext === ".txt" ||
    ext === ".md" ||
    ext === ".markdown" ||
    ext === ".csv" ||
    normalizedMime.startsWith("text/")
  ) {
    rawText = buffer.toString("utf8");
    sourceType = "text";
    provider = "utf8";
  } else if (ext === ".pdf" || normalizedMime === "application/pdf") {
    sourceType = "pdf";
    try {
      const pdfRes = await extractText(new Uint8Array(buffer), {
        mergePages: true,
      });
      pages = pdfRes.totalPages;
      rawText = (pdfRes.text || "").trim();
      provider = "unpdf";
    } catch {
      rawText = "";
    }

    // Fallback to Gemini multimodal for scanned/image-only PDFs
    if (rawText.length < 20) {
      rawText = await extractWithGeminiMultimodal({
        buffer,
        mimeType: "application/pdf",
        instruction:
          "Extract all readable client project requirements and text verbatim from this PDF. Do not summarize or invent anything not present in the document. Return plain text only.",
      });
      provider = "gemini_multimodal";
    }
  } else if (ext in AUDIO_MIME_BY_EXT || normalizedMime.startsWith("audio/")) {
    sourceType = "audio";
    const resolvedAudioMime =
      AUDIO_MIME_BY_EXT[ext] ||
      (normalizedMime.startsWith("audio/") ? normalizedMime : "audio/mpeg");
    rawText = await extractWithGeminiMultimodal({
      buffer,
      mimeType: resolvedAudioMime,
      instruction:
        "Transcribe this client meeting or voice-note audio verbatim. Preserve speaker turns if multiple people speak (e.g., 'Client:' / 'Developer:'). Do not add assumptions or summaries—return only the verbatim transcript.",
    });
    provider = "gemini_multimodal";
  } else {
    throw new Error(
      "Unsupported file type. Upload .pdf, .txt, .md, or audio (.mp3, .wav, .m4a, .ogg, .webm)."
    );
  }

  const sanitized = sanitizeRequestInput(rawText).slice(0, 25000);
  if (sanitized.trim().length < 10) {
    throw new Error(
      "Extracted text was shorter than 10 characters. Please verify the file contains readable speech or text."
    );
  }

  const redacted = redactSensitivePII(sanitized);
  return {
    text: redacted.redactedText,
    filename,
    source_type: sourceType,
    provider,
    pages,
    redactions_count: redacted.redactionsCount,
  };
}
