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
      className="bg-[linear-gradient(to_bottom,#19446A_0%,#122F52_30%,#0C1C3D_65%,#03021E_100%)] py-20 text-[#F4F4EE] lg:py-28"
    >
      <style>{CSS}</style>

      <h2
        id="partners-heading"
        className={`${headingFont.className} px-6 text-center text-4xl tracking-tight sm:text-5xl`}
      >
        Our partners
      </h2>

      <div className="partners-window mt-12 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_6%,#000_94%,transparent)]">
        <ul className="partners-belt flex w-max" style={paused ? { animationPlayState: "paused" } : undefined}>
          {BELT.map((partner, i) => {
            const copy = i >= PARTNERS.length;
            return (
              <li key={i} aria-hidden={copy || undefined} className={`mr-6 w-64 shrink-0 ${copy ? "partners-copy" : ""}`}>
                <a
                  href={partner.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={copy ? -1 : undefined}
                  className="flex h-full flex-col items-center rounded-sm bg-white p-6 text-center text-[#14233B] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#19446A]"
                >
                  <span className="relative block h-20 w-full">
                    <Image src={partner.logo} alt="" fill sizes="13rem" loading="eager" className="object-contain" />
                  </span>
                  <span className="mt-4 font-bold">{partner.name}</span>
                  <span className="mt-1 text-sm text-neutral-600">{partner.text}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-8 text-center">
        <button
          type="button"
          onClick={() => setPaused((value) => !value)}
          className="partners-pause text-sm text-[#F4F4EE]/70 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </section>
  );
}