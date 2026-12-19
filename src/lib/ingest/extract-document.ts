import zlib from "zlib";
import { redactSensitivePII, sanitizeRequestInput } from "@/lib/security/redact";

export type IngestSourceType = "text" | "pdf" | "audio";

export interface ExtractedDocumentResult {
  text: string;
  filename: string;
  source_type: IngestSourceType;
  provider: "utf8" | "pdf_stream" | "gemini_multimodal";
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

/**
 * Lightweight zero-dependency PDF text stream extractor (handles uncompressed
 * and FlateDecode text operators). Complex/scanned PDFs fall back to Gemini multimodal.
 */
function extractPdfTextFallback(buffer: Buffer): { text: string; pages: number } {
  const rawLatin = buffer.toString("latin1");
  const pageMatches = rawLatin.match(/\/Type\s*\/Page\b/g);
  const pages = pageMatches ? pageMatches.length : 1;

  const chunks: string[] = [];
  const collectOperators = (content: string) => {
    const tjMatches = content.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g) || [];
    for (const m of tjMatches) {
      const inner = m.replace(/\)\s*Tj$/, "").slice(1);
      chunks.push(
        inner
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, " ")
          .replace(/\\([()\\])/g, "$1")
      );
    }
    const tjArrays = content.match(/\[(.*?)\]\s*TJ/g) || [];
    for (const arr of tjArrays) {
      const parts = arr.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) || [];
      if (parts.length > 0) {
        chunks.push(
          parts
            .map((p) =>
              p
                .slice(1, -1)
                .replace(/\\n/g, "\n")
                .replace(/\\([()\\])/g, "$1")
            )
            .join("")
        );
      }
    }
  };

  // Scan raw content and FlateDecode streams
  collectOperators(rawLatin);
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(rawLatin)) !== null) {
    try {
      const inflated = zlib.inflateSync(Buffer.from(match[1], "latin1")).toString("latin1");
      collectOperators(inflated);
    } catch {
      // non-deflate stream (e.g. image/font) — ignore
    }
  }

  return {
    text: chunks.join(" ").replace(/\s+/g, " ").trim(),
    pages,
  };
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
    const parsed = extractPdfTextFallback(buffer);
    pages = parsed.pages;

    if (process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes("your-google-ai-studio")) {
      try {
        rawText = await extractWithGeminiMultimodal({
          buffer,
          mimeType: "application/pdf",
          instruction:
            "Extract all readable client project requirements and text verbatim from this PDF. Do not summarize or invent anything not present in the document. Return plain text only.",
        });
        provider = "gemini_multimodal";
      } catch {
        rawText = parsed.text;
        provider = "pdf_stream";
      }
    } else {
      rawText = parsed.text;
      provider = "pdf_stream";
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
