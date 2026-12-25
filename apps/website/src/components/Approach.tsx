"use client";

import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";
import { useEffect, useRef, useState } from "react";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

const SIGNUP_URL = "https://app.afyattude.org/signup";

const STAGES = [
  { name: "Discovery", text: "Understand your body and its metabolic health." },
  { name: "Commitment", text: "Risk assessment and goal setting." },
  { name: "Level Up", text: "Practical activities and accountability." },
  { name: "Optimise", text: "Build unstoppable momentum." },
  { name: "Freedom", text: "Gain control and inspire others." },
];

// Confirm these figures with the client before publishing.
const STATS = [
  { value: "1500+", label: "Patients" },
  { value: "20+", label: "Years" },
  { value: "5+", label: "Countries" },
];

const MARKERS = [
  "Waist",
  "Blood pressure",
  "Fasting blood sugar",
  "HbA1c (average sugar over about 3 months)",
  "Fasting insulin",
  "Triglycerides",
  "HDL cholesterol",
];

const TRACKS = [
  { name: "Liberal", text: "The most flexible carbohydrate level." },
  { name: "Moderate", text: "A middle level of carbohydrate intake." },
  { name: "Strict", text: "The lowest carbohydrate level." },
];

// Road geometry: five identical half-circles (radius 100) joined by short straights,
// so every bend has the same size and meets the next without a kink.
const ROAD =
  "M0 190V140A100 100 0 0 1 200 140V160A100 100 0 0 0 400 160V140A100 100 0 0 1 600 140V160A100 100 0 0 0 800 160V140A100 100 0 0 1 1000 140V190";
const VIEW = { x: -30, y: 10, width: 1060, height: 280 };
const ROAD_SECONDS = 4;

// How far along the road each step sits (0 to 1), so it appears as the road gets there.
const ROAD_LENGTH = 100 + 5 * Math.PI * 100 + 4 * 20;
const reachedAt = (index: number) =>
  ((50 + Math.PI * 50 + index * (Math.PI * 100 + 20)) / ROAD_LENGTH) * ROAD_SECONDS;

type Phase = "static" | "waiting" | "playing";

// Content stays visible without JavaScript or with reduced motion ("static").
function useDrawOnScroll() {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("static");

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
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { ref, phase };
}

function FreedomWalk() {
  const { ref, phase } = useDrawOnScroll();
  const hidden = phase === "waiting";
  // Only animate on the way in, never while hiding.
  const timing = (transition: string) => (phase === "playing" ? transition : "none");

  const roadStyle = {
    strokeDasharray: 1,
    strokeDashoffset: hidden ? 1 : 0,
    transition: timing(`stroke-dashoffset ${ROAD_SECONDS}s linear`),
  };

  const appear = (delay: number, from: string) => ({
    opacity: hidden ? 0 : 1,
    transform: hidden ? from : "none",
    transition: timing(
      `opacity .6s ease ${delay}s, transform .7s cubic-bezier(.34,1.56,.64,1) ${delay}s`,
    ),
  });

  return (
    <div ref={ref}>
      <h3 className={`${headingFont.className} text-center text-2xl uppercase tracking-[0.2em] text-[#091405]`}>
        The Freedom Walk
      </h3>

      {/* Phones: a straight road, top to bottom. Larger screens keep the list for screen readers. */}
      <ol className="mt-8 md:sr-only">
        {STAGES.map((stage, i) => (
          <li key={stage.name} className="relative flex gap-4 pb-8 last:pb-0">
            {i < STAGES.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-6 top-12 flex w-3 origin-top -translate-x-1/2 justify-center bg-[#23282a]"
                style={{
                  scale: hidden ? "1 0" : "1 1",
                  transition: timing(`scale .5s linear ${i * 0.6 + 0.3}s`),
                }}
              >
                <span className="h-full border-l border-dashed border-white" />
              </span>
            )}
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[3px] border-[#C62828] bg-white font-bold text-[#C62828]"
              style={appear(i * 0.6, "scale(.3)")}
            >
              0{i + 1}
            </span>
            <span style={appear(i * 0.6 + 0.15, "translateX(24px)")}>
              <span className={`${headingFont.className} block text-lg text-[#091405]`}>{stage.name}</span>
              <span className="block text-sm text-neutral-700">{stage.text}</span>
            </span>
          </li>
        ))}
      </ol>

      {/* Larger screens: the winding road */}
      <div aria-hidden="true" className="hidden py-14 md:block">
        <div className="relative">
          <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} className="block w-full overflow-visible">
            <defs>
              <mask id="road-reveal" maskUnits="userSpaceOnUse" x={VIEW.x} y={VIEW.y} width={VIEW.width} height={VIEW.height}>
                <path d={ROAD} pathLength={1} fill="none" stroke="#fff" strokeWidth="70" style={roadStyle} />
              </mask>
              <filter id="road-shadow" x="-10%" y="-20%" width="120%" height="150%">
                <feDropShadow dx="0" dy="7" stdDeviation="6" floodColor="#000" floodOpacity="0.25" />
              </filter>
            </defs>

            <g filter="url(#road-shadow)">
              <g mask="url(#road-reveal)" fill="none">
                {/* Kerb, edge lines, asphalt, then the broken centre line */}
                <path d={ROAD} stroke="#565c5f" strokeWidth="52" />
                <path d={ROAD} stroke="#e9e9e4" strokeWidth="44" />
                <path d={ROAD} stroke="#23282a" strokeWidth="39" />
                <path d={ROAD} stroke="#fff" strokeWidth="3" strokeDasharray="18 16" />
              </g>
            </g>

            {STAGES.map((stage, i) => (
              <g
                key={stage.name}
                style={{ ...appear(reachedAt(i), "scale(.2)"), transformOrigin: `${100 + i * 200}px 150px` }}
              >
                <circle cx={100 + i * 200} cy="150" r="50" fill="#fff" />
                <circle
                  cx={100 + i * 200}
                  cy="150"
                  r="50"
                  fill="none"
                  stroke="#C62828"
                  strokeWidth="5"
                  pathLength={1}
                  transform={`rotate(-90 ${100 + i * 200} 150)`}
                  style={{
                    strokeDasharray: 1,
                    strokeDashoffset: hidden ? 1 : 0,
                    transition: timing(`stroke-dashoffset .9s ease ${reachedAt(i) + 0.2}s`),
                  }}
                />
                <text x={100 + i * 200} y="164" textAnchor="middle" fontSize="40" fontWeight="700" fill="#C62828">
                  0{i + 1}
                </text>
              </g>
            ))}
          </svg>

          {STAGES.map((stage, i) => {
            const above = i % 2 === 1;
            return (
              <div
                key={stage.name}
                className="absolute w-[14.5%] -translate-x-1/2 text-center"
                style={{
                  left: `${((100 + i * 200 - VIEW.x) / VIEW.width) * 100}%`,
                  ...(above
                    ? { bottom: `${((VIEW.y + VIEW.height - 88) / VIEW.height) * 100}%` }
                    : { top: `${((212 - VIEW.y) / VIEW.height) * 100}%` }),
                }}
              >
                <div style={appear(reachedAt(i) + 0.25, above ? "translateY(-20px)" : "translateY(20px)")}>
                  <p className={`${headingFont.className} text-sm text-[#091405] 2xl:text-base`}>{stage.name}</p>
                  <p className="mt-1 text-xs leading-snug text-neutral-700 2xl:text-[13px]">{stage.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function OurApproach() {
  return (
    <section id="our-approach" aria-labelledby="approach-heading" className="bg-[#F4F0ED] text-[#091405]">
      {/* Red fading into off-white */}
      <div className="xl:bg-[linear-gradient(to_right,#C62828_0%,#C62828_calc(50%_-_170px),#F4F0ED_50%)]">
        <div className="mx-auto max-w-7xl xl:grid xl:grid-cols-[2fr_3fr] xl:items-center xl:gap-24 xl:px-6 xl:py-20">
          <div className="bg-[#C62828] px-6 pb-4 pt-16 text-white sm:px-10 xl:bg-transparent xl:p-0">
            <h2 id="approach-heading" className={`${headingFont.className} text-4xl sm:text-5xl xl:text-6xl`}>
              Our Approach
            </h2>
            <p className="mt-6 max-w-xl text-base leading-relaxed xl:max-w-md">
              Afyattude is more than a programme. It is a personal journey toward
              reclaiming your health and joy. It adapts to your lifestyle,
              offering freedom and flexibility as you take control of insulin,
              one smart choice at a time.
            </p>
            <p className="mt-4 max-w-xl text-base leading-relaxed xl:max-w-md">
              With simple, science-rooted tools and guidance, you can rediscover
              your strength, rebuild trust in your body and live with confidence.
            </p>
            <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
              {STATS.map((stat) => (
                <div key={stat.label} className="flex flex-col-reverse">
                  <dt className="text-sm">{stat.label}</dt>
                  <dd className={`${headingFont.className} text-3xl`}>{stat.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="bg-[linear-gradient(to_bottom,#C62828_0,#F4F0ED_7rem)] px-6 pb-4 pt-28 sm:px-10 xl:bg-none xl:p-0">
            <FreedomWalk />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 py-16 sm:px-10 lg:px-6 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h3 className={`${headingFont.className} text-3xl`}>Start with insulin</h3>
            <p className="mt-4 leading-relaxed">
              After you eat, insulin helps your cells take in sugar. If they
              respond poorly, your body releases more insulin to keep blood sugar
              in range. Over time this is linked to type 2 diabetes, heart disease
              and polycystic ovary syndrome (PCOS).
            </p>
            <p className="mt-4 leading-relaxed">
              We use the Insulin IQ approach to help you work on one of the main
              drivers of metabolic health.
            </p>
          </div>

          <div>
            <h3 className={`${headingFont.className} text-3xl`}>Seven markers, one clear picture</h3>
            <ul className="mt-4 flex flex-wrap gap-2">
              {MARKERS.map((marker) => (
                <li key={marker} className="rounded-full border border-[#C62828]/40 bg-white px-4 py-2 text-sm">
                  {marker}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm leading-relaxed text-neutral-700">
              We also work out your BMI, waist-to-height ratio and HOMA-IR, an
              estimate of insulin resistance. Blood tests are done at a
              laboratory, and each marker is rated low, moderate or highest risk.
            </p>
          </div>
        </div>

        <h3 className={`${headingFont.className} mt-16 text-3xl`}>Three meal tracks</h3>
        <p className="mt-3">You choose one, and your clinician confirms or adjusts it.</p>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {TRACKS.map((track) => (
            <li key={track.name} className="rounded-sm bg-white p-6 shadow-sm">
              <p className={`${headingFont.className} text-xl`}>{track.name}</p>
              <p className="mt-2 text-sm text-neutral-700">{track.text}</p>
            </li>
          ))}
        </ul>

        <div className="mt-12 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <a
            href={SIGNUP_URL}
            className="rounded-sm bg-[#C62828] px-7 py-4 text-center text-sm font-bold uppercase text-white hover:bg-[#A91F1F]"
          >
            Get started
          </a>
          <Link
            href="/appointment"
            className="rounded-sm border-2 border-[#091405] px-7 py-3.5 text-center text-sm font-bold uppercase hover:bg-[#091405] hover:text-white"
          >
            Book appointment
          </Link>
        </div>
      </div>
    </section>
  );
}