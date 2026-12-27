"use client";

import { Inter } from "next/font/google";
import type { FormEvent } from "react";
import ScrollReveal from "./ScrollReveal";

const font = Inter({ subsets: ["latin"] });

// Confirm that this number is on WhatsApp.
const WHATSAPP_URL = "https://wa.me/254739140078";

const field =
  "mt-2.5 w-full rounded-xl border border-transparent bg-[#F7F7F5] px-4 py-3 text-base font-normal text-black placeholder:text-neutral-500 focus:border-black focus:outline-none";
const label = "block text-sm font-bold";
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black";

function Icon({ path, className = "" }: { path: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-5 w-5 shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const PHONE =
  "M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.8 2z";
const PIN = "M12 22s8-7.6 8-13a8 8 0 10-16 0c0 5.4 8 13 8 13zM12 12a3 3 0 100-6 3 3 0 000 6z";
const CHAT = "M21 11.5a8.5 8.5 0 01-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1121 11.5z";

export default function Contact() {
  // Opens WhatsApp with the message filled in. The visitor presses send there.
  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = `${data.get("message")}\n\nName: ${data.get("name")}\nEmail: ${data.get("email")}`;
    window.open(`${WHATSAPP_URL}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <section id="contact" aria-labelledby="contact-heading" className={`${font.className} bg-[#F1F1EF] text-black`}>
      <div className="mx-auto grid max-w-[79rem] gap-10 px-5 py-12 sm:gap-12 sm:px-10 sm:py-14 lg:grid-cols-[23rem_1fr] lg:gap-[5.5rem]">
        <ScrollReveal>
          <h2 id="contact-heading" className="text-3xl font-bold tracking-tight sm:text-[2.6rem]">
            Get in Touch
          </h2>
          <p className="mt-4 text-base leading-relaxed text-neutral-800 sm:mt-5">
            Have questions about the programme, the app or wellness for your
            team? Drop us a line.
          </p>

          <ul className="mt-7 space-y-4 text-sm font-bold sm:mt-9 sm:text-base">
            <li>
              <a href="tel:+254739140078" className={`flex items-center gap-3 sm:gap-4 ${focusRing}`}>
                <Icon path={PHONE} className="text-[#17394D]" />
                +254 739 140 078
              </a>
            </li>
            <li className="flex items-start gap-3 sm:items-center sm:gap-4">
              <Icon path={PIN} className="mt-0.5 text-[#17394D] sm:mt-0" />
              KMA Centre, Block B.01, Upper Hill, Nairobi
            </li>
          </ul>

          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-7 inline-flex items-center gap-2.5 text-sm font-bold text-[#128C45] hover:underline sm:mt-8 sm:text-base ${focusRing}`}
          >
            <Icon path={CHAT} />
            Chat with us on WhatsApp
          </a>
        </ScrollReveal>

        <ScrollReveal delay={0.12}>
          <form onSubmit={sendMessage} className="grid content-start gap-x-6 gap-y-5 sm:grid-cols-2 sm:gap-y-6">
            <label className={label}>
              Name
              <input name="name" type="text" required autoComplete="name" placeholder="Your name" className={field} />
            </label>
            <label className={label}>
              Email
              <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={field} />
            </label>
            <label className={`${label} sm:col-span-2`}>
              Message
              <textarea name="message" required rows={5} placeholder="Hello, I'd like to ask about..." className={field} />
            </label>

            <div className="flex justify-end sm:col-span-2">
              <button
                type="submit"
                className={`shrink-0 rounded-sm border-2 border-white bg-black px-6 py-3 text-sm font-bold text-white shadow-lg transition-colors hover:bg-neutral-800 ${focusRing}`}
              >
                Send message
              </button>
            </div>
          </form>
        </ScrollReveal>
      </div>
    </section>
  );
}