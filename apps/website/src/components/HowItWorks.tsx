"use client";

import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";
import { useEffect, useRef, useState, type ReactElement } from "react";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

const SIGNUP_URL = "https://app.afyattude.org/signup";

const START_STEPS = [
  { title: "Sign up", text: "Create your account and consent to us handling your health information." },
  { title: "Share your baseline", text: "Age, height, weight, waist, conditions, medicines and support at home." },
  { title: "Add your markers", text: "Enter your seven health markers, then choose a meal track and weekly goals." },
  { title: "Write your letter", text: "A note to your future self, to open on day 90." },
  { title: "Clinician review", text: "Daily logging opens once a clinician approves your plan." },
];

const RHYTHM = [
  {
    when: "Every day",
    items: ["Start or end your fast", "Confirm or swap your planned meals", "Note sugar, movement, water, sleep, energy and stress"],
  },
  {
    when: "Every week",
    items: ["A check-in filled from your daily entries", "A new weekly theme", "A progress report, released after your clinician approves it"],
  },
  {
    when: "Days 30, 60 and 90",
    items: ["Lab follow-ups as your clinician advises", "A fresh look at your progress", "On day 90, your letter unlocks"],
  },
];

// Fades and lifts its content in when scrolled into view.
// Without JavaScript, or with reduced motion, the content simply stays visible.
function Reveal({ children, delay = 0, className = "" }: { children: ReactElement; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"static" | "waiting" | "playing">("static");

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    setPhase("waiting");
    if (typeof IntersectionObserver === "undefined") {
      setPhase("playing");
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setPhase("playing");
        observer.disconnect();
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: phase === "waiting" ? 0 : 1,
        transform: phase === "waiting" ? "translateY(28px)" : "none",
        transition: phase === "playing" ? `opacity .6s ease ${delay}s, transform .6s ease ${delay}s` : "none",
      }}
    >
      {children}
    </div>
  );
}

export default function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-heading" className="bg-[#30B6C4] text-[#091405]">
      <div className="mx-auto max-w-7xl px-6 py-20 sm:px-10 lg:px-6 lg:py-24">
        <Reveal className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-bold uppercase tracking-[0.2em]">How it works</p>
          <h2 id="how-heading" className={`${headingFont.className} mt-3 text-balance text-4xl sm:text-5xl xl:text-6xl`}>
            Your 90 days, step by step
          </h2>
          <p className="mt-5 text-lg">Here is what happens from the day you sign up.</p>
        </Reveal>

        <h3 className={`${headingFont.className} mt-16 text-2xl lg:text-center`}>Getting started</h3>
        <ol className="mt-8 grid lg:grid-cols-5">
          {START_STEPS.map((step, i) => (
            <li key={step.title} className="relative">
              {/* Connector to the next step: down on small screens, across on large ones */}
              {i < START_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-7 top-14 w-0.5 -translate-x-1/2 bg-[#091405] lg:bottom-auto lg:left-[calc(50%+1.75rem)] lg:top-7 lg:h-0.5 lg:w-[calc(100%-3.5rem)] lg:translate-x-0"
                />
              )}
              <Reveal delay={i * 0.25} className="flex gap-5 pb-10 lg:flex-col lg:items-center lg:px-3 lg:pb-0 lg:text-center">
                <span
                  aria-hidden="true"
                  className={`${headingFont.className} flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#091405] text-xl text-white`}
                >
                  {i + 1}
                </span>
                <span>
                  <span className={`${headingFont.className} block text-lg lg:mt-1`}>{step.title}</span>
                  <span className="mt-2 block text-sm leading-relaxed">{step.text}</span>
                </span>
              </Reveal>
            </li>
          ))}
        </ol>

        <h3 className={`${headingFont.className} mt-10 text-2xl lg:mt-20 lg:text-center`}>Once your plan is active</h3>
        <ul className="mt-8 grid gap-5 md:grid-cols-3">
          {RHYTHM.map((block, i) => (
            <li key={block.when} className="flex">
              <Reveal delay={i * 0.2} className="w-full rounded-sm bg-white p-7 shadow-lg">
                <p className={`${headingFont.className} text-xl`}>{block.when}</p>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed">
                  {block.items.map((item) => (
                    <li key={item} className="flex gap-3">
                      <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-[#C62828]" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                        <path d="M4 10l4 4 8-9" />
                      </svg>
                      {item}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </li>
          ))}
        </ul>

        <Reveal className="mt-5 grid gap-8 rounded-sm bg-[#091405] p-8 text-white md:grid-cols-2 lg:p-10">
          <div>
            <p className={`${headingFont.className} text-xl`}>A clinician stays with you</p>
            <p className="mt-3 text-sm leading-relaxed">
              Your clinician follows your trends between visits, so concerns can be
              picked up early and your plan adjusted. AI helps prepare drafts, and a
              clinician reviews them before they reach you.
            </p>
          </div>
          <div>
            <p className={`${headingFont.className} text-xl`}>Web and Android</p>
            <p className="mt-3 text-sm leading-relaxed">
              One account and the same records on both. The Android app can also scan
              barcodes and save your entries while you are offline.
            </p>
          </div>
        </Reveal>

        <div className="mt-12 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <a href={SIGNUP_URL} className="rounded-sm bg-[#C62828] px-7 py-4 text-center text-sm font-bold uppercase text-white hover:bg-[#A91F1F]">
            Get started
          </a>
          <Link href="/appointment" className="rounded-sm border-2 border-[#091405] px-7 py-3.5 text-center text-sm font-bold uppercase hover:bg-[#091405] hover:text-white">
            Book appointment
          </Link>
        </div>
      </div>
    </section>
  );
}