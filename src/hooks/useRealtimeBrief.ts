"use client";

import { useEffect, useRef, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { RealtimeEvent } from "@/lib/schemas/brief";

export type LiveConnectionState = "live" | "paused_polling";

/**
 * Subscribes to Supabase Realtime Broadcast channel `brief:{briefId}`
 * and automatically falls back to 5-second polling when disconnected or
 * when Supabase Realtime isn't configured.
 * Refetches immediately when reconnecting from a paused state and ignores
 * duplicate or out-of-order version events.
 */
export function useRealtimeBrief(params: {
  briefId: string | null | undefined;
  currentVersion: number;
  onVersionBump: () => void;
  enabled?: boolean;
}) {
  const { briefId, currentVersion, onVersionBump, enabled = true } = params;
  const [connectionState, setConnectionState] =
    useState<LiveConnectionState>("paused_polling");

  const versionRef = useRef(currentVersion);
  versionRef.current = currentVersion;

  const callbackRef = useRef(onVersionBump);
  callbackRef.current = onVersionBump;

  const seenEventVersionsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (!enabled || !briefId) return;

    seenEventVersionsRef.current = new Set();
    let pollingTimer: ReturnType<typeof setInterval> | null = null;
    let wasPausedOrDisconnected = false;

    const startPolling = () => {
      wasPausedOrDisconnected = true;
      setConnectionState("paused_polling");
      if (pollingTimer) return;
      pollingTimer = setInterval(() => {
        callbackRef.current();
      }, 5000);
    };

    const stopPolling = () => {
      if (pollingTimer) {
        clearInterval(pollingTimer);
        pollingTimer = null;
      }
    };

    if (!isSupabaseConfigured()) {
      startPolling();
      return () => stopPolling();
    }

    const supabase = createClient();
    if (!supabase) {
      startPolling();
      return () => stopPolling();
    }

    const channel = supabase.channel(`brief:${briefId}`);

    channel
      .on("broadcast", { event: "brief_change" }, (msg) => {
        const payload = msg.payload as Partial<RealtimeEvent> | undefined;
        if (!payload?.version || payload.brief_id !== briefId) return;
        // Ignore out-of-order or duplicate events; always refetch latest from server
        if (
          payload.version > versionRef.current &&
          !seenEventVersionsRef.current.has(payload.version)
        ) {
          seenEventVersionsRef.current.add(payload.version);
          callbackRef.current();
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          stopPolling();
          setConnectionState("live");
          if (wasPausedOrDisconnected) {
            wasPausedOrDisconnected = false;
            callbackRef.current();
          }
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          startPolling();
        }
      });

    return () => {
      stopPolling();
      supabase.removeChannel(channel);
    };
  }, [briefId, enabled]);

  return { connectionState };
}
