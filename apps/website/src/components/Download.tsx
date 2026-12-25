import Image from "next/image";
import { Figtree } from "next/font/google";

const font = Figtree({ subsets: ["latin"], weight: ["400", "500"] });

const STAIRS_IMAGE = "/stairs.jpg";
// Put the APK in /public, or paste the link where it is hosted.
const APK_URL = "/afyattude.apk";
// Paste the Play Store link once the listing is live.
const PLAY_STORE_URL = "";
const LOGIN_URL = "https://app.afyattude.org/login";

const button =
  "rounded-sm px-10 py-5 text-center text-xl font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";
const outline = `${button} border border-[#00D47A] text-white`;

export default function Download() {
  return (
    <section
      id="download"
      aria-labelledby="download-heading"
      className={`${font.className} relative flex min-h-[42rem] flex-col justify-end overflow-hidden bg-[linear-gradient(115deg,#22574D_0%,#1B463E_35%,#0C211D_70%,#000_100%)] text-white lg:min-h-[54rem] lg:bg-[linear-gradient(100deg,#22574D_0%,#1B463E_22%,#0C211D_38%,#000_52%)]`}
    >
      <div aria-hidden="true" className="absolute inset-0">
        <Image src={STAIRS_IMAGE} alt="" fill sizes="100vw" className="object-cover object-center" />
        <div className="absolute inset-0 bg-[linear-gradient(to_top,#000_0%,transparent_45%)] lg:bg-[linear-gradient(100deg,rgba(34,87,77,0.45)_0%,rgba(27,70,62,0.2)_22%,rgba(0,0,0,0.65)_40%,#000_55%)]" />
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