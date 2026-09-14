"use client";

import { useState } from "react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { SOCIAL_LINKS, MULO_MINT } from "@/lib/constants";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { shortenAddress, formatRelativeTime, explorerTokenUrl } from "@/lib/formatting";
import { ExternalIcon } from "@/components/ui/icons";

interface LocalComment {
  id: string;
  author: string;
  text: string;
  time: number;
}

const SHARE_TEXT = "MuloCoin — $MULO on Solana";

export function CommunityWidget() {
  const { walletState } = useWalletConnection();
  const { notify } = useToast();
  const [comments, setComments] = useState<LocalComment[]>([]);
  const [text, setText] = useState("");

  const author = walletState.publicKey
    ? shortenAddress(walletState.publicKey, 4)
    : "Anonymous";

  async function share() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "MuloCoin", text: SHARE_TEXT, url });
        return;
      } catch {
        // share dismissed
      }
    }
    try {
      await navigator.clipboard.writeText(`${SHARE_TEXT}\n${url}`);
      notify({
        title: "Copied ✓",
        message: "MuloCoin dashboard link copied to clipboard.",
        variant: "success",
      });
    } catch {
      notify({
        title: "Share unavailable",
        variant: "warning",
      });
    }
  }

  function postComment() {
    const trimmed = text.trim();
    if (!trimmed) return;
    setComments((prev) => [
      { id: Math.random().toString(36).slice(2), author, text: trimmed, time: Date.now() },
      ...prev,
    ]);
    setText("");
  }

  const socialLinks = [
    { key: "twitter", label: "Twitter", href: SOCIAL_LINKS.twitter },
    { key: "telegram", label: "Telegram", href: SOCIAL_LINKS.telegram },
    { key: "discord", label: "Discord", href: SOCIAL_LINKS.discord },
    { key: "whatsapp", label: "WhatsApp", href: SOCIAL_LINKS.whatsapp },
  ].filter((l) => l.href);

  return (
    <GlassCard className="flex flex-col gap-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Community
        </h3>
        <Button variant="gold" size="sm" onClick={share}>
          Share MuloCoin
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {socialLinks.length === 0 ? (
          <p className="text-xs muted-text">
            Social links are disabled until Twitter/Telegram/Discord/WhatsApp URLs
            are configured in environment variables.
          </p>
        ) : (
          socialLinks.map((link) => (
            <a
              key={link.key}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost text-xs"
            >
              {link.label}
            </a>
          ))
        )}
        <a
          href={explorerTokenUrl(MULO_MINT)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 hover:text-gold-strong transition-colors text-xs ml-1"
        >
          Explorer <ExternalIcon className="h-3.5 w-3.5" />
        </a>
      </div>

      <div>
        <p className="text-[0.65rem] font-semibold uppercase tracking-widest muted-text mb-1.5">
          Join the Community
        </p>
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") postComment();
            }}
            placeholder={walletState.publicKey ? "Write a comment..." : "Connect a wallet to comment as you"}
            className="input-dark"
            aria-label="Community comment"
          />
          <Button variant="gold" size="sm" disabled={!text.trim()} onClick={postComment}>
            Post
          </Button>
        </div>
      </div>

      {comments.length === 0 ? (
        <EmptyState title="No comments yet" message="Be the first to post." />
      ) : (
        <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {comments.map((comment) => (
            <li
              key={comment.id}
              className="rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono gold-text">{comment.author}</span>
                <span className="muted-text text-[0.68rem]">
                  {formatRelativeTime(comment.time)}
                </span>
              </div>
              <p className="mt-1 text-sm text-foreground/90 break-words">
                {comment.text}
              </p>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[0.68rem] muted-text">
        Comments are stored locally in your session. A persistent backend can be
        added later without changing the UI.
      </p>
    </GlassCard>
  );
}