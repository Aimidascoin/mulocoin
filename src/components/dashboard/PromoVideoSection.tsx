const VIDEO_TITLE = "MULOCOIN — GOLD IN THE DIGITAL AGE";
const VIDEO_SRC = "/video/mulcoin_promo_video1.mp4";

export function PromoVideoSection() {
  return (
    <section className="rounded-2xl border border-white/5 bg-[#08080a] overflow-hidden">
      <div className="px-5 pt-5 md:px-8 md:pt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
            Promo
          </p>
          <h2 className="mt-1.5 text-lg md:text-xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
            {VIDEO_TITLE}
          </h2>
        </div>
        <a
          href={VIDEO_SRC}
          download
          className="text-[0.65rem] font-semibold muted-text hover:text-gold-strong transition-colors"
        >
          Download video ↓
        </a>
      </div>
      <div className="p-4 md:p-5">
        <div className="relative aspect-video overflow-hidden rounded-xl border border-white/5 bg-black">
          <video
            className="h-full w-full object-contain"
            controls
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-label="MuloCoin promotional video — Gold in the Digital Age"
          >
            <source src={VIDEO_SRC} type="video/mp4" />
            Your browser doesn&apos;t support embedded video.{" "}
            <a href={VIDEO_SRC} target="_blank" rel="noopener noreferrer" className="gold-text underline">
              Open the promo video directly
            </a>
            .
          </video>
        </div>
      </div>
    </section>
  );
}