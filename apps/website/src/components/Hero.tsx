import Image from "next/image";
import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";
import { getAppUrl } from "@/lib/site-config";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

const HERO_IMAGE = "/Insulin resistance.png";
const LOGIN_URL = `${getAppUrl()}/login`;

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

export default function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden bg-black text-white lg:flex lg:min-h-[calc(100svh-3rem)] lg:items-center"
    >
      {/* Background image: on top for phones, full-bleed on desktop */}
      <div className="relative aspect-[5/4] bg-[linear-gradient(115deg,#22574D_0%,#1B463E_35%,#0C211D_70%,#000_100%)] sm:aspect-[4/3] lg:absolute lg:inset-0 lg:-z-10 lg:aspect-auto lg:bg-[linear-gradient(100deg,#22574D_0%,#1B463E_22%,#0C211D_38%,#000_52%)]">
        <div className="anim-fade-in relative h-full w-full lg:w-[50%]">
          <Image
            src={HERO_IMAGE}
            alt="Diagram showing conditions linked to insulin resistance, including type 2 diabetes, heart disease, stroke, obesity, PCOS, fatty liver, and high blood pressure"
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-contain object-center p-4 sm:p-6 lg:p-8"
          />
        </div>

        {/* Blend the right and bottom edges into black behind the text */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,#000_0%,transparent_25%)] lg:bg-[linear-gradient(to_right,transparent_0%,transparent_36%,rgba(0,0,0,0.55)_46%,#000_56%)]" />
      </div>

      <div className="relative px-5 pb-16 pt-4 sm:px-10 sm:pb-20 sm:pt-6 lg:ml-[46%] lg:max-w-4xl lg:py-10 lg:pl-0 lg:pr-12">
        <h1
          id="hero-heading"
          className={`${headingFont.className} anim-fade-up text-[2.25rem] leading-[1.06] sm:text-6xl 2xl:text-8xl`}
        >
          Your Path to Better Health
        </h1>

        <p
          className="anim-fade-up mt-4 text-base leading-relaxed sm:mt-6 sm:text-lg 2xl:text-2xl"
          style={{ animationDelay: "0.1s" }}
        >
          Insulin drives how your body uses energy. Understanding it is a
          powerful first step towards better metabolic health.
        </p>
        <p
          className="anim-fade-up mt-4 text-base leading-relaxed sm:mt-5 sm:text-lg 2xl:text-2xl"
          style={{ animationDelay: "0.2s" }}
        >
          Afyattude is a 90-day, clinician-guided programme that helps you build
          habits that last, with food you already know.
        </p>

        <div
          className="anim-fade-up mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row"
          style={{ animationDelay: "0.3s" }}
        >
          <Link
            href="/#contact"
            className={`w-full rounded-sm bg-[#C62828] px-7 py-3.5 text-center text-sm font-bold uppercase transition-colors hover:bg-[#A91F1F] sm:w-auto sm:py-4 ${focusRing}`}
          >
            Book appointment
          </Link>
          <a
            href={LOGIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full rounded-sm border-2 border-white px-7 py-3.5 text-center text-sm font-bold uppercase transition-colors hover:bg-white hover:text-black sm:w-auto ${focusRing}`}
          >
            Log in to web app
          </a>
        </div>
      </div>
    </section>
  );
}