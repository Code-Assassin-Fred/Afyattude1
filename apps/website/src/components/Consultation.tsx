import Image from "next/image";
import Link from "next/link";
import { Figtree } from "next/font/google";
import ScrollReveal from "./ScrollReveal";

const font = Figtree({ subsets: ["latin"], weight: ["400", "500"] });

export default function Consultation() {
  return (
    <section
      id="consultation"
      aria-labelledby="consultation-heading"
      className={`${font.className} grid bg-[#00361D] md:min-h-[clamp(20rem,25vw,30rem)] md:grid-cols-[56fr_44fr]`}
    >
      <div className="flex items-center px-5 py-12 sm:px-11 sm:py-16">
        <ScrollReveal>
          <h2
            id="consultation-heading"
            className="text-[clamp(2.25rem,8vw,4.5rem)] leading-none tracking-[-0.015em] text-white"
          >
            Schedule a
            <span className="block text-[#00D47A]">Consultation</span>
          </h2>
        </ScrollReveal>
      </div>

      <div className="relative flex min-h-60 items-center justify-center sm:min-h-80">
        <Image
          src="/Impact1.jpg"
          alt=""
          fill
          sizes="(min-width: 768px) 44vw, 100vw"
          className="object-cover grayscale"
        />
        <ScrollReveal delay={0.15} className="relative">
          <Link
            href="/#contact"
            className="inline-block rounded-sm bg-[#00D47A] px-7 py-3.5 text-base font-medium text-black transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            Book Online
          </Link>
        </ScrollReveal>
      </div>
    </section>
  );
}