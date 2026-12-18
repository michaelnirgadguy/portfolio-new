"use client";

import { FormEvent, RefObject, useEffect, useRef } from "react";
import type { useDictation } from "@/hooks/useDictation";
import { ArrowUp, Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import SystemLogBubble from "@/components/bubbles/SystemLogBubble";
import HeroPlayerBubble from "@/components/bubbles/HeroPlayerBubble";
import ProfileBubble from "@/components/bubbles/ProfileBubble";
import Act1FailWidget from "@/components/bubbles/Act1FailWidget";
import MegaCardBubble from "@/components/bubbles/MegaCardBubble";
import ContactCard from "@/components/ContactCard";
import type { Message } from "@/types/message";
import type { VideoItem } from "@/types/video";

type ChatConversationProps = {
  messages: Message[];
  input: string;
  isTyping: boolean;
  isRunningAct1: boolean;
  hasRunLanding: boolean;
  isActionLimitReached: boolean;
  inputPlaceholder: string;
  activeChips: string[];
  animateAct1Chips: boolean;
  voice: ReturnType<typeof useDictation>;
  scrollRef: RefObject<HTMLDivElement>;
  videosById: Map<string, VideoItem>;
  onInputChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onChipClick: (chip: string) => void;
  onOpenVideo: (video: VideoItem) => void;
  onPlayingChange: (videoId: string, sourceMessageId: string, isPlaying: boolean) => void;
  onMutedChange: (videoId: string, sourceMessageId: string, muted: boolean) => void;
  onReachedMidpoint: (videoId: string, sourceMessageId: string) => void;
  onReachedNearEnd: (videoId: string, sourceMessageId: string) => void;
  onPlayed5s: (videoId: string, sourceMessageId: string) => void;
  onPlayed10s: (videoId: string, sourceMessageId: string) => void;
  onScrubForward: (videoId: string, sourceMessageId: string, deltaSeconds: number) => void;
  onScrubBackward: (videoId: string, sourceMessageId: string, deltaSeconds: number) => void;
  onStoppedEarly: (videoId: string, sourceMessageId: string, seconds: number) => void;
};

export default function ChatConversation({
  messages,
  input,
  isTyping,
  isRunningAct1,
  hasRunLanding,
  isActionLimitReached,
  inputPlaceholder,
  activeChips,
  animateAct1Chips,
  voice,
  scrollRef,
  videosById,
  onInputChange,
  onSubmit,
  onChipClick,
  onOpenVideo,
  onPlayingChange,
  onMutedChange,
  onReachedMidpoint,
  onReachedNearEnd,
  onPlayed5s,
  onPlayed10s,
  onScrubForward,
  onScrubBackward,
  onStoppedEarly,
}: ChatConversationProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isInputDisabled = isTyping || isRunningAct1 || isActionLimitReached || voice.busy;
  const recording = voice.phase === "recording";
  const status = recording
    ? `Recording 0:${String(voice.seconds).padStart(2, "0")} / 0:30`
    : voice.phase === "asking" ? "Allow microphone access…" : "Transcribing…";
  const waiting = isTyping && !isRunningAct1;
  const pending = messages.some(msg => msg.role === "assistant" && msg.pending);
  const rows: Message[] = waiting && !pending
    ? [...messages, { id: "pending", role: "assistant", text: "", pending: true }]
    : messages;
  const wheel = (
    <div role="status" aria-label="Mimsy is thinking" className="h-10 w-10 overflow-hidden">
      <div className="hamster-wheel hamster-wheel--small" aria-hidden="true" />
    </div>
  );
  const slot = "flex shrink-0 min-h-[6rem] items-center sm:min-h-[4.5rem]";
  const isDesktop =
    typeof window !== "undefined" ? window.matchMedia("(min-width: 640px)").matches : false;

  useEffect(() => {
    if (isDesktop && !isInputDisabled) {
      inputRef.current?.focus();
    }
  }, [isDesktop, isInputDisabled]);

  function renderMessage(msg: Message) {
    if (msg.role === "system_log") {
      return <SystemLogBubble text={msg.text} />;
    }

    if (msg.role === "widget") {
      if (msg.type === "hero") {
        return (
          <HeroPlayerBubble
            video={videosById.get(msg.videoId)}
            sourceMessageId={msg.id}
            onPlayingChange={onPlayingChange}
            onMutedChange={onMutedChange}
            onReachedMidpoint={onReachedMidpoint}
            onReachedNearEnd={onReachedNearEnd}
            onPlayed5s={onPlayed5s}
            onPlayed10s={onPlayed10s}
            onScrubForward={onScrubForward}
            onScrubBackward={onScrubBackward}
            onStoppedEarly={onStoppedEarly}
          />
        );
      }
      if (msg.type === "gallery")
        return (
          <MegaCardBubble
            videoIds={msg.videoIds}
            videosById={videosById}
            onOpenVideo={(video) => onOpenVideo(video)}
          />
        );
      if (msg.type === "contact-card") return <ContactCard />;
      if (msg.type === "profile") return <ProfileBubble />;
      if (msg.type === "mega-card")
        return (
          <MegaCardBubble
            videoIds={msg.videoIds}
            videosById={videosById}
            onOpenVideo={(video) => onOpenVideo(video)}
          />
        );
      if (msg.type === "act1-fail") return <Act1FailWidget script={msg.script} lineDelayMs={msg.lineDelayMs} />;
    }

    const isUser = msg.role === "user";

    if (isUser) {
      return (
        <div className="flex w-full justify-end">
          <div className="max-w-[75%]">
            <div className="px-4 py-2 rounded-[var(--radius)] whitespace-pre-wrap leading-relaxed border shadow-[var(--bubble-shadow-strong)] bg-[linear-gradient(145deg,hsl(var(--bubble-user-from)),hsl(var(--bubble-user-to)))] border-[hsl(var(--bubble-user-border))] text-[hsl(var(--bubble-user-foreground))]">
              {msg.text}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex w-full justify-start">
        <div className="flex items-start gap-3 max-w-[92%] sm:max-w-[80%]">
          <img src="/bigger-avatar.png" alt="Mimsy" className="mt-1 h-10 w-10 rounded-full shrink-0" />
          <div className="flex-1 px-4 py-2 rounded-[var(--radius)] whitespace-pre-wrap leading-relaxed border shadow-[var(--bubble-shadow-soft)] bg-[linear-gradient(145deg,hsl(var(--bubble-assistant-from)),hsl(var(--bubble-assistant-to)))] text-[hsl(var(--bubble-assistant-foreground))] border-[hsl(var(--bubble-assistant-border))]">
            {msg.text}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="relative flex flex-1 flex-col overflow-hidden">
      {/* Start the connection while Mimsy thinks, without fetching any video. */}
      {isTyping && !isRunningAct1 && (
        <>
          <link rel="preconnect" href="https://player.mediadelivery.net" />
          <link rel="preconnect" href="https://assets.mediadelivery.net" />
        </>
      )}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex h-full w-full max-w-[50rem] flex-col space-y-4 px-4 pb-40 pt-6 sm:pb-36 md:px-6 md:pb-32">
          {rows.map((msg) => {
            const intro = msg.role === "assistant" && msg.videoIntro;
            const loading = msg.role === "assistant" && msg.pending;
            return (
              <div key={loading ? "pending" : msg.id} className={intro || loading ? slot : undefined}>
                {loading ? wheel : renderMessage(msg)}
              </div>
            );
          })}

          <div ref={scrollRef} />
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30">
        <div className="relative mx-auto flex w-full max-w-[50rem] flex-col gap-2 px-4 md:px-6">
          <form onSubmit={event => voice.busy ? event.preventDefault() : onSubmit(event)} className="pointer-events-auto mx-auto w-full max-w-3xl">
            {(voice.notice || recording) && (
              <div role="status" className="glass-surface mb-2 rounded-2xl px-4 py-2 text-sm">
                {recording ? "Stop to transcribe with OpenAI. Cancel to discard." : voice.notice}
              </div>
            )}
            <div className="glass-surface mx-auto flex items-center gap-1 rounded-full px-2 py-1.5">
              {voice.busy ? (
                <>
                  <button type="button" aria-label="Cancel dictation" onClick={voice.cancel}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full">
                    <X size={19} />
                  </button>
                  <span role="status" className="min-w-0 flex-1 text-sm tabular-nums">{status}</span>
                  {recording && (
                    <button type="button" onClick={voice.stop} aria-label="Stop and transcribe"
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose-600 text-white">
                      <Square size={16} fill="currentColor" />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={(event) => onInputChange(event.target.value)}
                    maxLength={280}
                    autoFocus={isDesktop}
                    placeholder={inputPlaceholder}
                    disabled={isInputDisabled}
                    className="min-w-0 flex-1 bg-transparent px-2 py-1 outline-none placeholder:text-muted-foreground disabled:opacity-50"
                  />
                  <button type="button" onClick={voice.start} disabled={isInputDisabled || input.length >= 280}
                    aria-label="Dictate a message" title="Dictate with OpenAI"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-black/5 disabled:opacity-50">
                    <Mic size={20} />
                  </button>
                  <Button
                    aria-label="Send message"
                    type="submit"
                    size="icon"
                    disabled={!hasRunLanding || isTyping || isRunningAct1 || isActionLimitReached}
                    variant="outlineAccent"
                    className="shrink-0 border-transparent hover:border-[hsl(var(--accent))]"
                  >
                    <ArrowUp className="h-5 w-5" strokeWidth={2.5} />
                  </Button>
                </>
              )}
            </div>
          </form>

          <div className="chip-scroll-hint pointer-events-auto mx-auto flex w-full max-w-3xl flex-nowrap items-center gap-2 overflow-x-auto px-0.5 pt-1 pb-1 no-scrollbar">
            {activeChips.map((chip, index) => (
              <button
                key={chip}
                type="button"
                onClick={() => onChipClick(chip)}
                disabled={isInputDisabled}
                className={`suggestion-chip pointer-events-auto shrink-0 disabled:cursor-not-allowed disabled:opacity-50 ${animateAct1Chips ? "fade-in" : ""}`}
                style={animateAct1Chips ? { animationDelay: `${index * 80}ms` } : undefined}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
