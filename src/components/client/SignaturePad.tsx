"use client";

import * as React from "react";
import { Eraser, PenTool, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ApprovalSignature } from "@/lib/schemas/brief";

interface SignaturePadProps {
  defaultName?: string;
  onChange: (signature: ApprovalSignature | undefined) => void;
  disabled?: boolean;
}

export function SignaturePad({
  defaultName = "",
  onChange,
  disabled = false,
}: SignaturePadProps) {
  const [mode, setMode] = React.useState<"draw" | "type">("draw");
  const [signerName, setSignerName] = React.useState(defaultName);
  const [hasStroke, setHasStroke] = React.useState(false);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const drawingRef = React.useRef(false);
  const lastPointRef = React.useRef<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    if (defaultName && !signerName) {
      setSignerName(defaultName);
    }
  }, [defaultName, signerName]);

  const emitTyped = React.useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) {
        onChange(undefined);
        return;
      }
      onChange({
        signer_name: trimmed.slice(0, 120),
        method: "typed",
        typed_text: trimmed.slice(0, 120),
      });
    },
    [onChange]
  );

  const emitDrawn = React.useCallback(
    (name: string) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        onChange(undefined);
        return;
      }
      const dataUrl = canvas.toDataURL("image/png");
      if (!dataUrl.startsWith("data:image/png;base64,") || dataUrl.length > 120000) {
        onChange(undefined);
        return;
      }
      const finalName = name.trim() || "Client";
      onChange({
        signer_name: finalName.slice(0, 120),
        method: "drawn",
        drawn_data_url: dataUrl,
      });
    },
    [onChange]
  );

  const clearCanvas = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    setHasStroke(false);
    onChange(undefined);
  }, [onChange]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const pt = getCoords(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = pt;

    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
      ctx.fill();
      setHasStroke(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) return;
    const pt = getCoords(e);
    const prev = lastPointRef.current;
    const ctx = canvasRef.current?.getContext("2d");
    if (!pt || !prev || !ctx) return;

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    emitDrawn(signerName);
  };

  const switchMode = (nextMode: "draw" | "type") => {
    setMode(nextMode);
    if (nextMode === "type") {
      emitTyped(signerName);
    } else if (hasStroke) {
      emitDrawn(signerName);
    } else {
      onChange(undefined);
    }
  };

  const handleNameChange = (value: string) => {
    setSignerName(value);
    if (mode === "type") {
      emitTyped(value);
    } else if (hasStroke) {
      emitDrawn(value);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Optional Signature (for Agreement Certificate)
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
          <button
            type="button"
            disabled={disabled}
            onClick={() => switchMode("draw")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
              mode === "draw"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            <PenTool className="h-3 w-3" />
            Draw
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => switchMode("type")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
              mode === "type"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            <Type className="h-3 w-3" />
            Type
          </button>
        </div>
      </div>

      <Input
        value={signerName}
        onChange={(e) => handleNameChange(e.target.value)}
        placeholder={mode === "type" ? "Type full name to sign" : "Signer full name (optional)"}
        className="h-9 text-xs bg-white dark:bg-slate-950"
        disabled={disabled}
        aria-label="Signer name"
      />

      {mode === "draw" ? (
        <div className="space-y-1.5">
          <div className="relative overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white dark:border-slate-600">
            <canvas
              ref={canvasRef}
              width={460}
              height={110}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-[110px] w-full touch-none cursor-crosshair block"
              aria-label="Signature drawing pad"
            />
            {!hasStroke && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                Draw your signature here
              </div>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500">
              Embedded with UTC timestamp & SHA-256 hash (IP-free).
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              disabled={disabled || !hasStroke}
              onClick={clearCanvas}
            >
              <Eraser className="h-3 w-3" />
              Clear
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-3 min-h-[68px] flex items-center justify-center dark:border-slate-600">
          {signerName.trim() ? (
            <span className="font-serif italic text-2xl tracking-wide text-slate-900 select-none">
              {signerName.trim()}
            </span>
          ) : (
            <span className="text-xs text-slate-400">
              Preview of your typed signature
            </span>
          )}
        </div>
      )}
    </div>
  );
}
