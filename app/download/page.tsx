import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import {
  DownloadAppButton,
  DownloadAppHint,
} from "@/components/dashboard/DownloadAppButton";
import { AndroidIcon, ShieldIcon } from "@/components/ui/icons";
import { ANDROID_APP_VERSION, ANDROID_APK_PATH } from "@/lib/appDownload";

export const metadata: Metadata = buildPageMetadata({
  title: "Download the MuloCoin App",
  description:
    "Get the official MuloCoin Android app. Live $MULO price, curve progress, holders and trades — the same verified on-chain data as the website, in your pocket.",
  path: "/download",

});

const STEPS = [
  {
    title: "Tap “Download App”",
    body: "Your phone downloads the official MuloCoin APK (about 2 MB).",
  },
  {
    title: "Open the downloaded file",
    body: "Find mulocoin-android.apk in your notifications or Downloads folder and tap it.",
  },
  {
    title: "Allow the install",
    body: "Android may ask to allow installs from this source. Tap Settings → allow, then go back.",
  },
  {
    title: "Install and open",
    body: "Tap Install, then Open. MuloCoin is now on your home screen — open it any time.",
  },
];

const HIGHLIGHTS = [
  "Live $MULO price, curve progress and holders",
  "Opens www.mulocoin.online with real on-chain data",
  "No fake data, no mock numbers — ever",
  "External links (Solscan, X, Telegram) open safely in your browser",
];

export default function DownloadPage() {
  return (
    <div className="space-y-12 md:space-y-16">
      <section className="text-center max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-4 py-1.5 text-[0.6rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
          <AndroidIcon className="h-3.5 w-3.5" />
          Android app
        </div>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          Download the MuloCoin App
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          The same verified MuloCoin dashboard you use on the web — packaged as a
          native Android app that opens straight to the live site.
        </p>

        <div className="mt-8 flex flex-col items-center gap-3">
          <DownloadAppButton size="lg" />
          <DownloadAppHint />
          <p className="text-[0.62rem] muted-text">
            Version {ANDROID_APP_VERSION} · Android 8.0+ · ~2 MB
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-8">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-5">
          What you get
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {HIGHLIGHTS.map((h) => (
            <li key={h} className="flex items-start gap-3 text-sm muted-text">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <ShieldIcon className="h-3 w-3" />
              </span>
              {h}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Install in four steps
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {STEPS.map((step, i) => (
            <div key={step.title} className="glass-card p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-xs font-black text-gold-strong">
                  {i + 1}
                </span>
                <h3 className="text-sm font-bold text-foreground">{step.title}</h3>
              </div>
              <p className="mt-2 text-[0.8rem] muted-text leading-relaxed">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-gold/25 bg-gradient-to-r from-gold/10 via-transparent to-gold/10 px-6 md:px-10 py-8 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Prefer the browser?
        </p>
        <p className="mt-2 text-sm muted-text leading-relaxed max-w-xl mx-auto">
          The app opens the same live site. You can keep using MuloCoin on the web
          — or{" "}
          <Link href="/" className="font-semibold text-gold-strong hover:underline">
            go to the dashboard
          </Link>
          .
        </p>
        <p className="mt-4 text-[0.62rem] muted-text break-all">
          Direct file: {ANDROID_APK_PATH}
        </p>
      </section>
    </div>
  );
}
