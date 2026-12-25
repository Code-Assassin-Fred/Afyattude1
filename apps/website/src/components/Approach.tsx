import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";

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

// The winding road: arches over steps 1, 3, 5 and dips under steps 2 and 4.
const ROAD =
  "M0 165C0 90 35 50 100 50C165 50 200 80 200 120C200 160 235 190 300 190C365 190 400 160 400 120C400 80 435 50 500 50C565 50 600 80 600 120C600 160 635 190 700 190C765 190 800 160 800 120C800 80 835 50 900 50C965 50 1000 90 1000 165";

function StageLabel({ index }: { index: number }) {
  const stage = STAGES[index];
  if (!stage) return null;

  return (
    <div className="px-1 text-center">
      <p className={`${headingFont.className} text-sm text-[#091405] xl:text-base`}>{stage.name}</p>
      <p className="mt-1 text-xs leading-snug text-neutral-600 xl:text-[13px]">{stage.text}</p>
    </div>
  );
}

function FreedomWalk() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-xl">
      <h3
        className={`${headingFont.className} bg-[#091405] py-3 text-center text-lg uppercase tracking-wide text-white sm:text-xl`}
      >
        The Freedom Walk
      </h3>

      {/* Phones: a simple list. Larger screens keep it for screen readers only. */}
      <ol className="p-6 md:sr-only">
        {STAGES.map((stage, i) => (
          <li key={stage.name} className="relative flex gap-4 pb-6 last:pb-0">
            {i < STAGES.length - 1 && (
              <span aria-hidden="true" className="absolute bottom-0 left-5 top-10 w-1 -translate-x-1/2 bg-[#1f2420]" />
            )}
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#C62828] text-sm font-bold text-[#C62828]"
            >
              0{i + 1}
            </span>
            <span>
              <span className={`${headingFont.className} block text-base text-[#091405]`}>{stage.name}</span>
              <span className="block text-sm text-neutral-600">{stage.text}</span>
            </span>
          </li>
        ))}
      </ol>

      {/* Larger screens: the road */}
      <div aria-hidden="true" className="hidden px-3 py-6 md:block">
        {/* Labels for steps 2 and 4 sit above the road */}
        <div className="grid min-h-16 grid-cols-5 items-end">
          <span />
          <StageLabel index={1} />
          <span />
          <StageLabel index={3} />
          <span />
        </div>

        <svg viewBox="0 0 1000 240" className="w-full">
          <path d={ROAD} fill="none" stroke="#1f2420" strokeWidth="32" />
          <path d={ROAD} fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="16 14" />
          {STAGES.map((stage, i) => (
            <g key={stage.name}>
              <circle cx={100 + i * 200} cy="120" r="42" fill="#fff" stroke="#C62828" strokeWidth="3" />
              <text x={100 + i * 200} y="132" textAnchor="middle" fontSize="34" fontWeight="700" fill="#C62828">
                0{i + 1}
              </text>
            </g>
          ))}
        </svg>

        {/* Labels for steps 1, 3 and 5 sit below */}
        <div className="grid min-h-16 grid-cols-5 items-start">
          <StageLabel index={0} />
          <span />
          <StageLabel index={2} />
          <span />
          <StageLabel index={4} />
        </div>
      </div>
    </div>
  );
}

export default function OurApproach() {
  return (
    <section id="our-approach" aria-labelledby="approach-heading" className="bg-[#F4F0ED] text-[#091405]">
      {/* Red fading into off-white */}
      <div className="lg:bg-[linear-gradient(to_right,#C62828_0%,#C62828_36%,#F4F0ED_54%)]">
        <div className="mx-auto max-w-7xl lg:grid lg:grid-cols-[2fr_3fr] lg:items-center lg:gap-12 lg:px-6 lg:py-24">
          <div className="bg-[#C62828] px-6 pb-4 pt-16 text-white sm:px-10 lg:bg-transparent lg:p-0">
            <h2 id="approach-heading" className={`${headingFont.className} text-4xl sm:text-5xl xl:text-6xl`}>
              Our Approach
            </h2>
            <p className="mt-6 max-w-xl text-base leading-relaxed lg:max-w-md">
              Afyattude is more than a programme. It is a personal journey toward
              reclaiming your health and joy. It adapts to your lifestyle,
              offering freedom and flexibility as you take control of insulin,
              one smart choice at a time.
            </p>
            <p className="mt-4 max-w-xl text-base leading-relaxed lg:max-w-md">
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

          <div className="bg-gradient-to-b from-[#C62828] to-[#F4F0ED] to-40% px-4 pb-12 pt-8 sm:px-10 lg:bg-none lg:p-0">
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
            <li key={track.name} className="rounded-xl border-t-4 border-[#C62828] bg-white p-6 shadow-sm">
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