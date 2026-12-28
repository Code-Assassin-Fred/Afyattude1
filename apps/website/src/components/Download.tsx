import Image from "next/image";
import { Figtree } from "next/font/google";
import ScrollReveal from "./ScrollReveal";
import { getApkUrl, getAppUrl } from "@/lib/site-config";

const font = Figtree({ subsets: ["latin"], weight: ["400", "500"] });

const STAIRS_IMAGE = "/stairs.jpg";
// Put the APK in /public, or set NEXT_PUBLIC_APK_URL to where it is hosted.
const APK_URL = getApkUrl();
// Paste the Play Store link once the listing is live.
const PLAY_STORE_URL = "";
const LOGIN_URL = `${getAppUrl()}/login`;

const button =
  "w-full rounded-sm px-6 py-3.5 text-center text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:w-auto sm:py-3";
const outline = `${button} border border-[#00D47A] text-white`;

export default function Download() {
  return (
    <section
      id="download"
      aria-labelledby="download-heading"
      className={`${font.className} relative flex min-h-[22rem] flex-col justify-end overflow-hidden bg-[#091405] text-white sm:min-h-[24rem] lg:min-h-[26rem]`}
    >
      <div aria-hidden="true" className="absolute inset-0">
        <Image src={STAIRS_IMAGE} alt="" fill sizes="100vw" className="object-cover object-center" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(9,20,5,0.3)_0%,rgba(9,20,5,0.46)_25%,rgba(9,20,5,0.66)_50%,rgba(9,20,5,0.86)_75%,#091405_100%)]" />
      </div>

      <ScrollReveal className="relative px-5 pb-8 pt-12 sm:px-12 lg:pb-10">
        <h2
          id="download-heading"
          className="text-[clamp(2.1rem,7.5vw,6rem)] leading-[1.02] tracking-[-0.015em] [text-shadow:0_2px_18px_rgba(0,0,0,0.45)]"
        >
          Your Best Self-Care
          <span className="block text-[#00D47A]">Starts Here</span>
        </h2>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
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

          <a
            href={LOGIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${outline} hover:bg-[#00D47A] hover:text-black`}
          >
            Log in to web app
          </a>
        </div>
      </ScrollReveal>
    </section>
  );
}