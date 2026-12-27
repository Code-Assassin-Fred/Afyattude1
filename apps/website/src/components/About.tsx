"use client";

import Image from "next/image";
import { Bricolage_Grotesque } from "next/font/google";
import { createElement, useEffect, useRef, useState, type ReactNode } from "react";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

// Paper grain: a small noise tile generated in SVG, so there is no image file to add.
const PAPER_GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="240" height="240" filter="url(#n)" opacity="0.3"/></svg>',
)}")`;

// Softens the photo's bottom and side edges so no cut-off line shows.
const EDGE_FADE =
  "linear-gradient(to bottom, #000 72%, transparent), linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)";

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
      className="bg-[#FBFAF7] text-black"
      style={{ backgroundImage: PAPER_GRAIN }}
    >
      <div className="mx-auto max-w-6xl px-5 pb-14 pt-8 sm:px-10 sm:pb-20 lg:pb-28 lg:pt-10">
        <Reveal className="text-center">
          <h2
            id="about-heading"
            className={`${headingFont.className} whitespace-nowrap text-[clamp(1.25rem,6.2vw,3.75rem)] leading-tight`}
          >
            Real people. Real change.
          </h2>
        </Reveal>

        <Reveal delay={0.15} className="mx-auto mt-6 max-w-3xl text-left text-base leading-relaxed sm:mt-8 sm:text-lg">
          <p>
            Afyattude helps people and teams get their energy back through changes
            they can actually keep. It starts with insulin, the hormone that
            drives how your body uses energy. Powered by Afya Watch Institute.
          </p>
        </Reveal>

        <div className="mt-8 grid items-center gap-8 sm:mt-12 sm:gap-10 md:grid-cols-[2fr_3fr] lg:gap-16">
          {/* Multiply makes the photo's white backdrop take on the paper colour. */}
          <Reveal className="mix-blend-multiply">
            <div
              className="relative mx-auto aspect-[4/5] w-full max-w-[18rem] sm:max-w-sm"
              style={{
                maskImage: EDGE_FADE,
                WebkitMaskImage: EDGE_FADE,
                maskComposite: "intersect",
                WebkitMaskComposite: "source-in",
              }}
            >
              <Image
                src="/founder.jpg"
                alt="Joseph Ndiang'ui Githinji, founder of Afyattude"
                fill
                sizes="(min-width: 768px) 24rem, 90vw"
                className="object-cover object-top brightness-[1.04] contrast-[1.04]"
              />
            </div>
          </Reveal>

          <Reveal delay={0.2}>
            <h3 className={`${headingFont.className} text-2xl sm:text-3xl lg:text-4xl`}>
              Meet Coach Joseph
            </h3>
            <p className="mt-1.5 text-xs font-bold uppercase tracking-wide sm:mt-2 sm:text-sm">
              Joseph Ndiang&apos;ui Githinji, Founder
            </p>
            <p className="mt-4 text-base leading-relaxed sm:mt-6 sm:text-lg">
              A registered nurse, health economist and Insulin IQ certified health
              coach, Joseph brings over 20 years of experience in healthcare and
              policy-level health improvements. He combines practical insights
              with expert knowledge.
            </p>
            <h4 className={`${headingFont.className} mt-6 text-lg sm:mt-8 sm:text-xl`}>
              Personal journey
            </h4>
            <p className="mt-2.5 text-base leading-relaxed sm:mt-3 sm:text-lg">
              Motivated by personal experiences and his daughter&apos;s
              encouragement, Joseph became certified in Insulin IQ&apos;s nutrition
              and lifestyle strategies. He specialises in reversing insulin
              resistance and achieving lifelong insulin control for better health.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}