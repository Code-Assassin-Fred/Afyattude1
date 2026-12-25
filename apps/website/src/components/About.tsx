"use client";

import Image from "next/image";
import { Bricolage_Grotesque } from "next/font/google";
import { createElement, useEffect, useRef, useState, type ReactNode } from "react";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

// Paper grain: a small noise tile generated in SVG, so there is no image file to add.
const PAPER_GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="240" height="240" filter="url(#n)" opacity="0.3"/></svg>',
)}")`;

// Fades content in on scroll. It stays visible without JavaScript or with reduced motion.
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
        transition: phase === "playing" ? `opacity .7s ease ${delay}s, transform .7s ease ${delay}s` : "none",
      },
    },
    children,
  );
}

export default function About() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="bg-[#FBFAF7] text-[#091405]"
      style={{ backgroundImage: PAPER_GRAIN }}
    >
      <div className="mx-auto max-w-6xl px-6 py-20 sm:px-10 lg:py-28">
        <Reveal className="text-center">
          <h2
            id="about-heading"
            className={`${headingFont.className} whitespace-nowrap text-[clamp(1.3rem,6.6vw,3.75rem)] leading-tight`}
          >
            Real people. Real change.
          </h2>
        </Reveal>

        <Reveal delay={0.15} className="mx-auto mt-8 max-w-3xl text-center text-lg leading-relaxed">
          <p>
            Afyattude helps people and teams get their energy back through changes
            they can actually keep. It starts with insulin, the hormone that
            drives how your body uses energy. Powered by Afya Watch Institute.
          </p>
        </Reveal>

        <div className="mt-16 grid items-center gap-10 md:grid-cols-[2fr_3fr] lg:gap-16">
          <Reveal>
            <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-sm bg-neutral-200 shadow-xl">
              <Image
                src="/founder.jpg"
                alt="Joseph Ndiang'ui Githinji, founder of Afyattude"
                fill
                sizes="(min-width: 768px) 24rem, 90vw"
                className="object-cover object-top"
              />
            </div>
          </Reveal>

          <Reveal delay={0.2}>
            <h3 className={`${headingFont.className} text-3xl text-[#C62828] sm:text-4xl`}>
              Meet Coach Joseph
            </h3>
            <p className="mt-2 text-sm font-bold uppercase tracking-wide">
              Joseph Ndiang&apos;ui Githinji, Founder
            </p>
            <p className="mt-6 text-lg leading-relaxed">
              Joseph is the person behind Afyattude. Through Afya Watch Institute,
              he helps people understand what insulin is doing in their bodies and
              turn that into everyday habits.
            </p>
            <p className="mt-4 text-lg leading-relaxed">
              His idea is simple: no crash plans and no guilt. Just one smart
              choice at a time, with food you already know.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}