"use client";

import { useEffect, useRef, useState } from "react";

const VIDEO_TITLE = "MULOCOIN — GOLD IN THE DIGITAL AGE";
const VIDEO_SRC = "/video/mulcoin_promo_video1.mp4";
const VIDEO_POSTER = "/branding/image7-two.jpg";

export function PromoVideoSection() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin: "400px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    videoRef.current?.play().catch(() => {});
  }, [inView]);

  return (
    <section className="rounded-2xl border border-white/5 bg-[#08080a] overflow-hidden">
      <div className="px-5 pt-5 md:px-8 md:pt-6">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Promo
        </p>
        <h2 className="mt-1.5 text-lg md:text-xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
          {VIDEO_TITLE}
        </h2>
      </div>
      <div className="p-4 md:p-5">
        <div className="relative aspect-video overflow-hidden rounded-xl border border-white/5 bg-black">
          <video
            ref={videoRef}
            className="h-full w-full object-contain"
            controls
            controlsList="nodownload"
            disablePictureInPicture
            autoPlay
            muted
            loop
            playsInline
            preload={inView ? "metadata" : "none"}
            poster={VIDEO_POSTER}
            aria-label="MuloCoin promotional video — Gold in the Digital Age"
            onContextMenu={(event) => event.preventDefault()}
          >
            <source src={VIDEO_SRC} type="video/mp4" />
            Your browser doesn&apos;t support embedded video.
          </video>
        </div>
      </div>
    </section>
  );
}