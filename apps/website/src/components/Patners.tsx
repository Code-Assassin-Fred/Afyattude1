"use client";

import Image from "next/image";
import { Manrope } from "next/font/google";
import { useState } from "react";

const headingFont = Manrope({ subsets: ["latin"], weight: "300" });

// Files live in /public. Names must match exactly, including capitals and spaces.
const PARTNERS = [
  { name: "Green Life Wellness", text: "Comprehensive wellness solutions", logo: "/greenlife.png", url: "https://greenlifewellness.co.ke/" },
  { name: "Insulin IQ", text: "Smart diabetes management", logo: "/InsulinIQ.png", url: "https://insuliniq.com/" },
  { name: "Cerba Lancet Kenya", text: "Advanced diagnostic services", logo: "/Cerba Lancet.png", url: "https://cerbalancetafrica.com/" },
  { name: "PEARL Hospital", text: "Excellence in healthcare", logo: "/Pearl Hospital.png", url: "https://pearlhospital.co.ke/" },
  { name: "DKL", text: "Innovative and accessible medical laboratory services", logo: "/dkl.png", url: "https://www.dkl.co.ke/" },
];

// The belt holds four copies so it stays full on wide screens. Sliding by half loops with no jump.
const BELT = [...PARTNERS, ...PARTNERS, ...PARTNERS, ...PARTNERS];

const CSS = `
@keyframes partners-belt { from { transform: translateX(-50%); } to { transform: translateX(0); } }
.partners-belt { animation: partners-belt 45s linear infinite; }
.partners-window:hover .partners-belt,
.partners-window:focus-within .partners-belt { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .partners-belt { animation: none; width: auto; flex-wrap: wrap; justify-content: center; row-gap: 1.5rem; }
  .partners-copy, .partners-pause { display: none; }
}
`;

export default function Partners() {
  const [paused, setPaused] = useState(false);

  return (
    <section
      id="partners"
      aria-labelledby="partners-heading"
      className="bg-[linear-gradient(to_bottom,#19446A_0%,#122F52_30%,#0C1C3D_65%,#03021E_100%)] py-14 text-[#F4F4EE] sm:py-20 lg:py-28"
    >
      <style>{CSS}</style>

      <h2
        id="partners-heading"
        className={`${headingFont.className} px-5 text-center text-3xl tracking-tight sm:px-6 sm:text-4xl lg:text-5xl`}
      >
        Our partners
      </h2>

      <div className="partners-window mt-8 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_6%,#000_94%,transparent)] sm:mt-12">
        <ul className="partners-belt flex w-max" style={paused ? { animationPlayState: "paused" } : undefined}>
          {BELT.map((partner, i) => {
            const copy = i >= PARTNERS.length;
            return (
              <li key={i} aria-hidden={copy || undefined} className={`mr-4 w-52 shrink-0 sm:mr-6 sm:w-64 ${copy ? "partners-copy" : ""}`}>
                <a
                  href={partner.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={copy ? -1 : undefined}
                  className="flex h-full flex-col items-center rounded-sm bg-white p-4 text-center text-[#14233B] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#19446A] sm:p-6"
                >
                  <span className="relative block h-16 w-full sm:h-20">
                    <Image src={partner.logo} alt="" fill sizes="13rem" loading="eager" className="object-contain" />
                  </span>
                  <span className="mt-3 text-sm font-bold sm:mt-4 sm:text-base">{partner.name}</span>
                  <span className="mt-1 text-xs text-neutral-600 sm:text-sm">{partner.text}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-6 text-center sm:mt-8">
        <button
          type="button"
          onClick={() => setPaused((value) => !value)}
          className="partners-pause px-4 py-2 text-sm text-[#F4F4EE]/70 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </section>
  );
}