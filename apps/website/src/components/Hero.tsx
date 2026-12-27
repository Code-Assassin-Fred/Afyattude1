import Image from "next/image";
import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], weight: "800" });

const HERO_IMAGE = "/Insulin resistance.png";
const LOGIN_URL = "https://app.afyattude.org/login";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

export default function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden bg-[linear-gradient(180deg,#1B463E_0%,#0C211D_35%,#000_65%)] text-white lg:flex lg:min-h-[calc(100svh-3rem)] lg:items-center lg:bg-[linear-gradient(100deg,#22574D_0%,#1B463E_22%,#0C211D_38%,#000_52%)]"
    >
      <div className="mx-auto grid w-full max-w-7xl items-center gap-8 px-6 py-10 sm:px-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12 lg:px-12 lg:py-12">
        <div className="mx-auto w-full max-w-md sm:max-w-lg lg:max-w-none">
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white p-3 shadow-2xl sm:p-5">
            <Image
              src={HERO_IMAGE}
              alt="Diagram showing conditions linked to insulin resistance, including type 2 diabetes, heart disease, stroke, obesity, PCOS, fatty liver, and high blood pressure"
              fill
              priority
              sizes="(min-width: 1024px) 42vw, (min-width: 640px) 32rem, 90vw"
              className="object-contain p-2 sm:p-4"
            />
          </div>
        </div>

        <div className="max-w-4xl pb-4 lg:pb-0">
          <h1
            id="hero-heading"
            className={`${headingFont.className} text-4xl leading-[1.05] sm:text-6xl 2xl:text-8xl`}
          >
            Your Path to Better Health
          </h1>

          <p className="mt-6 text-base leading-relaxed sm:text-lg 2xl:text-2xl">
            Insulin drives how your body uses energy. Understanding it is a
            powerful first step towards better metabolic health.
          </p>
          <p className="mt-5 text-base leading-relaxed sm:text-lg 2xl:text-2xl">
            Afyattude is a 90-day, clinician-guided programme that helps you build
            habits that last, with food you already know.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/#contact"
              className={`rounded-sm bg-[#C62828] px-7 py-4 text-center text-sm font-bold uppercase transition-colors hover:bg-[#A91F1F] ${focusRing}`}
            >
              Book appointment
            </Link>
            <a
              href={LOGIN_URL}
              className={`rounded-sm border-2 border-white px-7 py-3.5 text-center text-sm font-bold uppercase transition-colors hover:bg-white hover:text-black ${focusRing}`}
            >
              Log in to web app
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}