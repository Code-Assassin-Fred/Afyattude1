import Image from "next/image";
import Link from "next/link";
import { Figtree } from "next/font/google";

const font = Figtree({ subsets: ["latin"], weight: ["400", "500"] });

export default function Consultation() {
  return (
    <section
      id="consultation"
      aria-labelledby="consultation-heading"
      className={`${font.className} grid bg-[#00361D] md:min-h-[clamp(20rem,25vw,30rem)] md:grid-cols-[56fr_44fr]`}
    >
      <div className="flex items-center px-6 py-16 sm:px-11">
        <h2
          id="consultation-heading"
          className="text-[clamp(2.75rem,3.75vw,4.5rem)] leading-none tracking-[-0.015em] text-white"
        >
          Schedule a
          <span className="block text-[#00D47A]">Consultation</span>
        </h2>
      </div>

      <div className="relative flex min-h-80 items-center justify-center">
        <Image
          src="/Impact1.jpg"
          alt=""
          fill
          sizes="(min-width: 768px) 44vw, 100vw"
          className="object-cover grayscale"
        />
        <Link
          href="/appointment"
          className="relative rounded-xl bg-[#00D47A] px-[2.1rem] py-4 text-[1.375rem] font-medium text-black transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          Book Online
        </Link>
      </div>
    </section>
  );
}