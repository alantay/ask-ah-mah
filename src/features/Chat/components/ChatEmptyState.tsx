"use client";

import type { ReactNode } from "react";

import Image from "next/image";

import { Stamp } from "@/features/shared/components/Stamp";

// The three example openers, echoing the initial greeting bullets. Tapping one
// sends it straight to Ah Mah as a quick start.
const PROMPTS = [
  { label: "What you have", example: "Got some chicken and rice" },
  { label: "Your tools", example: "I have a wok" },
  { label: "Or just ask", example: "What can I make for dinner?" },
] as const;

interface ChatEmptyStateProps {
  onSend: (text: string) => void;
  onCookWith: () => void;
  // The message composer, rendered as the closing element of the hero so the
  // input sits with the greeting instead of pinned to the bottom of the column.
  composer: ReactNode;
}

/**
 * First-run hero — the composed welcome shown while a chat has no messages yet.
 * Fills the chat column (which would otherwise be a tall empty void on desktop)
 * with a stamped Ah Mah mark, the greeting, three tappable opener cards, and the
 * quick-start chips. Once the first message is sent, the normal message thread
 * takes over — the greeting is not repeated as a bubble, so a thread opens on
 * the user's own words and Ah Mah's first turn is her actual reply.
 */
export function ChatEmptyState({
  onSend,
  onCookWith,
  composer,
}: ChatEmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* `m-auto` centers the hero when there's room but collapses to the top
          and scrolls when the viewport is too short to fit it — unlike
          `justify-center`, which would clip the composer out of reach. */}
      <div className="m-auto flex w-full max-w-2xl flex-col items-center px-4 py-10 text-center animate-in fade-in slide-in-from-bottom-2 duration-500 [@media(max-height:720px)]:py-5">
        {/* Stamped Ah Mah mark — dropped on short viewports to save height */}
        <Stamp className="size-16 mb-5 [@media(max-height:720px)]:hidden">
          <span className="relative size-10">
            <Image
              src="/granny-icon.png"
              alt="Ah Mah"
              fill
              className="object-contain"
            />
          </span>
        </Stamp>

        {/* Greeting */}
        <h1 className="font-display text-heading sm:text-display font-semibold tracking-tight leading-[1.1] text-foreground text-balance">
          Aiyoh, you&rsquo;re here &mdash;{" "}
          <span className="italic text-primary">good!</span>
        </h1>
        <p className="font-display italic text-emphasis sm:text-lg text-muted-foreground mt-2.5 leading-relaxed text-balance">
          I&rsquo;m Ah Mah. Tell me what&rsquo;s in your kitchen and we cook
          something together, can?
        </p>

        {/* Opener cards */}
        <div className="mt-7 grid w-full gap-2.5 text-left sm:grid-cols-3 [@media(max-height:720px)]:mt-4">
          {PROMPTS.map((p) => (
            <button
              key={p.label}
              onClick={() => onSend(p.example)}
              className="group flex min-h-[5.25rem] flex-col items-start gap-1.5 rounded-xl border border-border bg-card p-3.5 text-left shadow-[0_1px_0_var(--border-soft)] transition-all duration-150 hover:border-primary hover:shadow-[0_0_0_2px_oklch(0.56_0.135_35/0.14),0_1px_0_var(--border-soft)] cursor-pointer"
            >
              <span className="font-sans text-eyebrow font-bold uppercase tracking-[0.14em] text-ink-faint">
                {p.label}
              </span>
              <span className="font-display text-emphasis leading-snug text-foreground">
                &ldquo;{p.example}&rdquo;
              </span>
            </button>
          ))}
        </div>

        {/* Secondary path — browse the pantry instead of typing an opener */}
        <button
          onClick={onCookWith}
          className="mt-6 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline cursor-pointer [@media(max-height:720px)]:mt-3"
        >
          🥬 Or pick from your kitchen →
        </button>

        {/* Composer — sits with the hero so typing feels like the next step */}
        <div className="mt-8 w-full [@media(max-height:720px)]:mt-4">{composer}</div>
      </div>
    </div>
  );
}
