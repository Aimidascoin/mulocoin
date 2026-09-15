"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { WhatsAppIcon } from "@/components/ui/icons";
import { SOCIAL_LINKS } from "@/lib/constants";

const QUICK_QUESTIONS: {
  key: string;
  label: string;
  text: string;
}[] = [
  {
    key: "buy",
    label: "How do I buy $MULO?",
    text: "Hi MuloCoin team — how do I buy $MULO? I'd like a quick walkthrough.",
  },
  {
    key: "verify",
    label: "Is this really not a rug?",
    text: "Hi MuloCoin team — I'm verifying $MULO for a rug. Can you point me to the on-chain proof?",
  },
  {
    key: "receipt",
    label: "Help me read my trust receipt",
    text: "Hi MuloCoin team — I need help reading one of the checks on my trust receipt.",
  },
  {
    key: "notify",
    label: "Notify me when $MULO graduates",
    text: "Hi MuloCoin team — add me to launch alerts so I get notified when $MULO graduates and the curve migrates to a public pool.",
  },
  {
    key: "other",
    label: "Something else",
    text: "Hi MuloCoin team — I have a question about $MULO.",
  },
  {
    key: "report",
    label: "I found a fake MuloCoin",
    text: "Hi MuloCoin team — I think I found someone impersonating MuloCoin (different contract / domain / handle). Where do I send the details?",
  },
];

function orderedQuestions(pathname: string, preset: string | null) {
  const contextKey = pathname.startsWith("/trade")
    ? "buy"
    : pathname.startsWith("/trust-receipt")
    ? "receipt"
    : pathname.startsWith("/verify")
    ? "report"
    : pathname.startsWith("/rug-check") || pathname.startsWith("/status")
    ? "verify"
    : null;
  const leadKey =
    preset && QUICK_QUESTIONS.some((q) => q.key === preset) ? preset : contextKey;
  const rest = QUICK_QUESTIONS.filter((q) => q.key !== leadKey);
  const lead = QUICK_QUESTIONS.find((q) => q.key === leadKey);
  return lead ? [lead, ...rest] : QUICK_QUESTIONS;
}

function presetFromSearch(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const p = new URLSearchParams(window.location.search).get("preset");
    return p && QUICK_QUESTIONS.some((q) => q.key === p) ? p : null;
  } catch {
    return null;
  }
}

export function WhatsAppChatButton() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();
  const questions = orderedQuestions(pathname, presetFromSearch());

  useEffect(() => {
    if (presetFromSearch() == null) return;
    const t = window.setTimeout(() => setOpen(true), 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node) &&
        (event.target as HTMLElement | null)?.closest?.("[data-wa-bubble]") == null
      ) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const bubbleHref = SOCIAL_LINKS.whatsapp || "https://wa.me/27712836773";

  return (
    <div
      ref={rootRef}
      className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 flex flex-col items-end gap-3"
    >
      {open && (
        <div className="w-72 overflow-hidden rounded-2xl border border-white/10 bg-[#0d1117] shadow-2xl shadow-black/60">
          <div className="flex items-center gap-3 border-b border-white/5 bg-[#25D366]/10 px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
              <WhatsAppIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">MuloCoin Support</p>
              <p className="text-[0.68rem] text-emerald-400">
                Typically replies within minutes
              </p>
            </div>
          </div>
          <div className="p-2">
            {questions.map((q) => (
              <a
                key={q.key}
                href={`https://wa.me/27712836773?text=${encodeURIComponent(q.text)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl px-3 py-2.5 text-[0.8rem] text-foreground/85 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                {q.label}
              </a>
            ))}
          </div>
          <a
            href={bubbleHref}
            target="_blank"
            rel="noopener noreferrer"
            className="block border-t border-white/5 px-4 py-2 text-center text-[0.68rem] font-semibold muted-text transition-colors hover:text-gold-strong"
          >
            Open full chat →
          </a>
        </div>
      )}

      <button
        type="button"
        data-wa-bubble
        onClick={() => setOpen((v) => !v)}
        aria-label={
          open ? "Close WhatsApp chat menu" : "Chat with MuloCoin on WhatsApp"
        }
        aria-expanded={open}
        className="group relative flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-emerald-900/40 transition-transform hover:scale-110 hover:bg-[#1ebe5b]"
      >
        {!open && (
          <span
            className="absolute inset-0 rounded-full bg-emerald-500/50 animate-ping opacity-60"
            aria-hidden
          />
        )}
        {open ? (
          <span className="text-2xl leading-none" aria-hidden>
            ×
          </span>
        ) : (
          <WhatsAppIcon className="h-8 w-8" />
        )}
      </button>
    </div>
  );
}