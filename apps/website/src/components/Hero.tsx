"use client";

import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";
import { useEffect, useRef, useState } from "react";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

// Put these files in your /public folder.
const BACKGROUND_VIDEO = "/videos/hero.mp4";
const POSTER_IMAGE = "/images/hero-poster.jpg";
const LOGIN_URL = "https://app.afyattude.org/login";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

export default function Hero() {
  const backgroundRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = backgroundRef.current;
    if (!video) return;

    video.muted = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.pause();
    } else {
      video.play().catch(() => {
        // The browser blocked autoplay, so the poster stays on screen.
      });
    }
    setPlaying(!video.paused);
  }, []);

  const toggleBackground = () => {
    const video = backgroundRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden bg-black text-white lg:flex lg:min-h-[calc(100svh-3rem)] lg:items-center"
    >
      {/* Silent background video: on top for phones, full-bleed on desktop */}
      <div className="relative aspect-[4/3] bg-[linear-gradient(115deg,#22574D_0%,#1B463E_35%,#0C211D_70%,#000_100%)] sm:aspect-video lg:absolute lg:inset-0 lg:-z-10 lg:aspect-auto lg:bg-[linear-gradient(100deg,#22574D_0%,#1B463E_22%,#0C211D_38%,#000_52%)]">
        <video
          ref={backgroundRef}
          className="h-full w-full object-cover object-center lg:w-[62%] lg:object-top"
          poster={POSTER_IMAGE}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          <source src={BACKGROUND_VIDEO} type="video/mp4" />
        </video>

        {/* Teal tint over the footage, then a fade into black behind the text */}
        <div className="absolute inset-0 bg-[linear-gradient(to_top,#000_0%,transparent_45%)] lg:bg-[linear-gradient(to_right,rgba(34,87,77,0.45)_0%,rgba(27,70,62,0.2)_22%,rgba(0,0,0,0.65)_40%,#000_55%)]" />

        <button
          type="button"
          onClick={toggleBackground}
          aria-label={playing ? "Pause background video" : "Play background video"}
          className={`absolute bottom-4 left-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 ${focusRing}`}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
            {playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
          </svg>
        </button>
      </div>

      <div className="relative px-6 pb-14 pt-6 sm:px-10 lg:ml-[46%] lg:max-w-4xl lg:py-10 lg:pl-0 lg:pr-12">
        <h1
          id="hero-heading"
          className={`${headingFont.className} text-4xl leading-[1.05] sm:text-6xl 2xl:text-8xl`}
        >
          Your Path to Better Health
        </h1>

        <p className="mt-6 text-base leading-relaxed sm:text-lg 2xl:text-2xl">
          Insulin drives how your body uses energy. Understanding it is a
          powerful first step towards better metabolic health.
        </p>
        <p className="mt-5 text-base leading-relaxed sm:text-lg 2xl:text-2xl">
          Afyattude is a 90-day, clinician-guided programme that helps you build
          habits that last, with food you already know.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/appointment"
            className={`rounded-sm bg-[#C62828] px-7 py-4 text-center text-sm font-bold uppercase transition-colors hover:bg-[#A91F1F] ${focusRing}`}
          >
            Book appointment
          </Link>
          <a
            href={LOGIN_URL}
            className={`rounded-sm border-2 border-white px-7 py-3.5 text-center text-sm font-bold uppercase transition-colors hover:bg-white hover:text-black ${focusRing}`}
          >
            Log in to web app
          </a>
        </div>
      </div>
    </section>
  );
}