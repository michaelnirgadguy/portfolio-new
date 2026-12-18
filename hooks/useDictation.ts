"use client";

import { useEffect, useRef, useState } from "react";

type Phase = "idle" | "asking" | "recording" | "transcribing";

export function useDictation(input: string, setInput: (value: string) => void) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState("");
  const current = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);

  function cancel() {
    current.current?.abort();
    current.current = null;
    setPhase("idle");
    setNotice("");
  }

  useEffect(() => {
    function hide() { if (document.hidden && recorder.current) cancel(); }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      current.current?.abort();
    };
  }, []);

  async function start() {
    if (current.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice("Try the microphone on your keyboard instead.");
      return;
    }
    const session = new AbortController();
    current.current = session;
    const { signal } = session;
    setNotice("");
    setPhase("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true }, video: false,
      });
      const release = () => stream.getTracks().forEach(track => track.stop());
      if (signal.aborted || document.hidden) { release(); return; }
      signal.addEventListener("abort", release, { once: true });
      window.dispatchEvent(new CustomEvent("mimsy:video:play", { detail: { playerId: "microphone" } }));
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"]
        .find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("Unsupported recording");
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
      const parts: Blob[] = [];
      const audio = await new Promise<Blob>((resolve, reject) => {
        rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
        rec.onerror = () => reject(new Error("Recording failed"));
        rec.onstop = () => resolve(new Blob(parts, { type: mimeType.split(";")[0] }));
        rec.start();
        recorder.current = rec;
        setSeconds(0);
        setPhase("recording");
        const started = Date.now();
        const clock = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
        const limit = window.setTimeout(() => { if (rec.state === "recording") rec.stop(); }, 30000);
        const cleanup = () => {
          window.clearInterval(clock);
          window.clearTimeout(limit);
          if (recorder.current === rec) recorder.current = null;
          release();
        };
        signal.addEventListener("abort", () => {
          cleanup();
          if (rec.state === "recording") rec.stop();
          reject(new Error("Cancelled"));
        }, { once: true });
        rec.addEventListener("stop", cleanup, { once: true });
        rec.addEventListener("error", cleanup, { once: true });
      });
      if (signal.aborted) return;
      if (!audio.size) { setNotice("No sound captured. Try again."); return; }
      setPhase("transcribing");
      const res = await fetch("/api/transcribe", {
        method: "POST", body: audio, signal, headers: { "x-mimsy-voice": "1" },
      });
      if (!res.ok) throw new Error("Transcription failed");
      const { text } = await res.json();
      if (signal.aborted) return;
      const draft = [input.trimEnd(), text.trim()].filter(Boolean).join(" ");
      setInput(draft.slice(0, 280));
      if (draft.length > 280) setNotice("Kept the first 280 characters. Review before sending.");
    } catch (error) {
      if (!signal.aborted) setNotice(error instanceof Error && error.name === "NotAllowedError"
        ? "Microphone blocked. Allow access in your browser or use keyboard dictation."
        : "Couldn’t capture your words. Try again or use keyboard dictation.");
    } finally {
      if (current.current === session) {
        current.current = null;
        session.abort();
        setPhase("idle");
      }
    }
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }
  return { phase, seconds, notice, start, stop, cancel, busy: phase !== "idle" };
}
