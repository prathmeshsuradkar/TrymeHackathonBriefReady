"use client";

import * as React from "react";
import { Loader2, Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function VoiceDictationButton({
  onTranscript,
  enableServerAudioFallback = false,
  disabled = false,
}: {
  onTranscript: (spokenText: string) => void;
  enableServerAudioFallback?: boolean;
  disabled?: boolean;
}) {
  const [listening, setListening] = React.useState(false);
  const [transcribing, setTranscribing] = React.useState(false);
  const [interimText, setInterimText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);

  React.useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
        recorderRef.current?.stop();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  function getSpeechCtor(): SpeechRecognitionCtor | null {
    if (typeof window === "undefined") return null;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  }

  async function startAudioFallback() {
    if (!enableServerAudioFallback) {
      setError(
        "Live browser Speech-to-Text requires Chrome, Edge, or Safari. Sign in to use Gemini audio transcription fallback on /briefs/new."
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (blob.size === 0) return;

        setTranscribing(true);
        try {
          const form = new FormData();
          form.append("file", new File([blob], "dictation.webm", { type: "audio/webm" }));
          const res = await fetch("/api/briefs/ingest", {
            method: "POST",
            body: form,
          });
          const data = await res.json();
          if (!res.ok) {
            setError(data.message || "Could not transcribe voice recording.");
            return;
          }
          if (data.text) onTranscript(data.text);
        } catch {
          setError("Network error while transcribing voice recording.");
        } finally {
          setTranscribing(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setListening(true);
    } catch {
      setError("Microphone permission denied.");
    }
  }

  function handleToggle() {
    setError(null);
    setInterimText("");

    if (listening) {
      try {
        recognitionRef.current?.stop();
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
        }
      } catch {
        // ignore stop errors
      }
      setListening(false);
      return;
    }

    const SpeechCtor = getSpeechCtor();
    if (!SpeechCtor) {
      void startAudioFallback();
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalChunk += `${transcript} `;
          } else {
            interimChunk += transcript;
          }
        }
        if (finalChunk.trim()) {
          onTranscript(finalChunk.trim());
        }
        setInterimText(interimChunk.trim());
      };

      recognition.onerror = (ev) => {
        if (ev.error && ev.error !== "no-speech" && ev.error !== "aborted") {
          setError(`Dictation error (${ev.error}).`);
        }
        setListening(false);
        setInterimText("");
      };

      recognition.onend = () => {
        setListening(false);
        setInterimText("");
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      void startAudioFallback();
    }
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={listening ? "destructive" : "outline"}
        onClick={handleToggle}
        disabled={disabled || transcribing}
      >
        {transcribing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Transcribing...
          </>
        ) : listening ? (
          <>
            <MicOff className="h-3.5 w-3.5 animate-pulse" />
            Stop Dictation
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5 text-indigo-500" />
            Voice Dictation
          </>
        )}
      </Button>
      {listening && (
        <Badge variant="missing">
          Listening{interimText ? `: "${interimText}"` : "..."}
        </Badge>
      )}
      {error && (
        <span role="alert" className="text-[11px] text-red-500">
          {error}
        </span>
      )}
    </div>
  );
}
