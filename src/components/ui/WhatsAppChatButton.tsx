"use client";

import { WhatsAppIcon } from "@/components/ui/icons";
import { SOCIAL_LINKS } from "@/lib/constants";

export function WhatsAppChatButton() {
  const href = SOCIAL_LINKS.whatsapp || "https://wa.me/27712836773";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with MuloCoin on WhatsApp"
      title="Chat with MuloCoin on WhatsApp"
      className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 group"
    >
      <span className="absolute inset-0 rounded-full bg-emerald-500/60 animate-ping opacity-60" aria-hidden />
      <span className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-emerald-900/40 transition-transform group-hover:scale-110 group-hover:bg-[#1ebe5b]">
        <WhatsAppIcon className="h-7 w-7" />
      </span>
    </a>
  );
}