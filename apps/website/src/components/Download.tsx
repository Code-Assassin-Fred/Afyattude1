import Image from "next/image";
import { Figtree } from "next/font/google";

const font = Figtree({ subsets: ["latin"], weight: ["400", "500"] });

// Put the staircase photo in /public with this name.
const STAIRS_IMAGE = "/stairs.jpg";
// Put the APK in /public, or paste the link where it is hosted.
const APK_URL = "/afyattude.apk";
// Paste the Play Store link once the listing is live.
const PLAY_STORE_URL = "";
const LOGIN_URL = "https://app.afyattude.org/login";

const button =
  "rounded-xl px-8 py-4 text-center text-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";
const outline = `${button} border border-[#00D47A] text-white`;

export default function Download() {
  return (
    <section
      id="download"
      aria-labelledby="download-heading"
      className={`${font.className} relative flex min-h-[46rem] flex-col justify-end overflow-hidden bg-[#02150B] text-white lg:min-h-[58rem]`}
    >
      {/* Photo, with the dark green rising over its lower half */}
      <div className="absolute inset-x-0 top-0 bottom-24 bg-[#9CC5DA]">
        <Image src={STAIRS_IMAGE} alt="" fill sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_35%,rgba(2,21,11,0.45)_58%,rgba(2,21,11,0.85)_80%,#02150B_100%)]" />
      </div>

      <div className="relative px-6 pb-20 sm:px-12 lg:pb-32">
        <h2
          id="download-heading"
          className="text-[clamp(2.5rem,5vw,6rem)] leading-[1.02] tracking-[-0.015em] [text-shadow:0_2px_18px_rgba(0,0,0,0.45)]"
        >
          Your Best Self-Care
          <span className="block text-[#00D47A]">Starts Here</span>
        </h2>

        <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:gap-5">
          <a href={APK_URL} download className={`${button} bg-[#00D47A] text-black hover:bg-white`}>
            Download APK
          </a>

          {PLAY_STORE_URL ? (
            <a href={PLAY_STORE_URL} className={`${outline} hover:bg-[#00D47A] hover:text-black`}>
              Get it on Google Play
            </a>
          ) : (
            <span className={`${outline} opacity-60`}>Google Play: coming soon</span>
          )}

          <a href={LOGIN_URL} className={`${outline} hover:bg-[#00D47A] hover:text-black`}>
            Log in to web app
          </a>
        </div>
      </div>
    </section>
  );
}