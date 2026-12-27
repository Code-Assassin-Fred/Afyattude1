"use client";

import { Bricolage_Grotesque } from "next/font/google";
import { createElement, useEffect, useRef, useState, type ReactNode } from "react";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

const START_STEPS = [
  { title: "Create your account", text: "Sign up with Google or email, then choose your health-data consent preferences." },
  { title: "Share your baseline", text: "Tell your care team about your age, sex, height, weight, waist, conditions, medicines and support at home." },
  { title: "Clinician review", text: "Your care team reviews your baseline. Daily programme tools open once your enrollment is approved." },
];

const RHYTHM = [
  {
    when: "Every day",
    items: ["Start or end a fast", "Log blood sugar, movement, hydration, sleep, mood and symptoms", "Record meals manually, by barcode or photo"],
  },
  {
    when: "Every week",
    items: ["Set a weekly goal and complete a check-in", "Review your progress charts and daily trends", "Reflect on wins, challenges and next steps"],
  },
  {
    when: "With your care team",
    items: ["Send symptoms or questions to your clinician", "Receive clinical responses only after clinician review", "Access progress reports after your clinician releases them"],
  },
];

// Fades and lifts its content in when scrolled into view.
// Without JavaScript, or with reduced motion, the content simply stays visible.
function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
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

  return createElement(
    "div",
    {
      ref,
      className,
      style: {
        opacity: phase === "waiting" ? 0 : 1,
        transform: phase === "waiting" ? "translateY(28px)" : "none",
        transition: phase === "playing" ? `opacity .6s ease ${delay}s, transform .6s ease ${delay}s` : "none",
      },
    },
    children,
  );
}

export default function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-heading" className="bg-[#091405] text-white">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-10 sm:py-20 lg:px-6 lg:py-24">
        <Reveal className="text-center">
          <h2
            id="how-heading"
            className={`${headingFont.className} whitespace-nowrap text-[clamp(1.35rem,6.5vw,3.75rem)] leading-tight`}
          >
            Small moves. Big energy.
          </h2>
        </Reveal>

        <h3 className={`${headingFont.className} mt-10 text-xl sm:mt-16 sm:text-2xl lg:text-center`}>Kick off</h3>
        <ol className="mt-6 grid sm:mt-8 lg:grid-cols-3">
          {START_STEPS.map((step, i) => (
            <li key={step.title} className="relative">
              {/* Connector to the next step: down on small screens, across on large ones */}
              {i < START_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-[1.375rem] top-11 w-0.5 -translate-x-1/2 bg-white/70 sm:left-7 sm:top-14 lg:bottom-auto lg:left-[calc(50%+1.75rem)] lg:top-7 lg:h-0.5 lg:w-[calc(100%-3.5rem)] lg:translate-x-0"
                />
              )}
              <Reveal delay={i * 0.25} className="flex gap-4 pb-8 sm:gap-5 sm:pb-10 lg:flex-col lg:items-center lg:px-3 lg:pb-0 lg:text-center">
                <span
                  aria-hidden="true"
                  className={`${headingFont.className} flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-lg text-[#091405] sm:h-14 sm:w-14 sm:text-xl`}
                >
                  {i + 1}
                </span>
                <span>
                  <span className={`${headingFont.className} block text-base sm:text-lg lg:mt-1`}>{step.title}</span>
                  <span className="mt-1.5 block text-sm leading-relaxed sm:mt-2">{step.text}</span>
                </span>
              </Reveal>
            </li>
          ))}
        </ol>

        <h3 className={`${headingFont.className} mt-8 text-xl sm:mt-10 sm:text-2xl lg:mt-20 lg:text-center`}>Keep it going</h3>
        <ul className="mt-6 grid gap-4 sm:mt-8 sm:gap-5 md:grid-cols-3">
          {RHYTHM.map((block, i) => (
            <li key={block.when} className="flex">
              <Reveal delay={i * 0.2} className="w-full rounded-sm bg-white p-5 text-[#091405] shadow-lg sm:p-7">
                <p className={`${headingFont.className} text-lg text-[#C62828] sm:text-xl`}>{block.when}</p>
                <ul className="mt-3 space-y-2.5 text-sm leading-relaxed sm:mt-4 sm:space-y-3">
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

        <Reveal className="mt-4 grid gap-6 rounded-sm bg-[#1B463E] p-6 text-white sm:mt-5 sm:gap-8 sm:p-8 md:grid-cols-2 lg:p-10">
          <div>
            <p className={`${headingFont.className} text-lg sm:text-xl`}>A clinician stays with you</p>
            <p className="mt-2.5 text-sm leading-relaxed sm:mt-3">
              Your care team reviews your baseline, symptoms and progress. Clinical
              responses and reports are shared only after clinician review. AI can
              help prepare drafts, but a clinician approves them before they reach you.
            </p>
          </div>
          <div>
            <p className={`${headingFont.className} text-lg sm:text-xl`}>Web and Android</p>
            <p className="mt-2.5 text-sm leading-relaxed sm:mt-3">
              One account and the same records on both. The Android app can also scan
              barcodes and save your entries while you are offline.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}