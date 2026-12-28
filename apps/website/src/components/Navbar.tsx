"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Exo_2 } from "next/font/google";
import { useEffect, useRef, useState } from "react";
import { getAppUrl } from "@/lib/site-config";

const logoFont = Exo_2({ subsets: ["latin"], weight: "900", style: "italic" });

const APP_URL = getAppUrl();

const MAIN_LINKS = [
  { label: "Home", href: "/" },
  { label: "About", href: "/#about" },
  { label: "How it works", href: "/#how-it-works" },
];

const MENU_LINKS = [
  { label: "Our approach", href: "/#our-approach" },
  { label: "Consultation", href: "/#consultation" },
  { label: "Contact", href: "/#contact" },
  { label: "Get the app", href: "/#download" },
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B6B]";

function Logo() {
  return (
    <Link
      href="/"
      aria-label="Afyattude home"
      className={`${logoFont.className} flex shrink-0 flex-col ${focusRing}`}
    >
      <span aria-hidden="true" className="flex items-end text-2xl leading-none sm:text-4xl">
        <span className="text-[#48A915]">Afy</span>
        {/* The running figure stands in for the "a" */}
        <svg viewBox="0 0 64 56" className="mx-0.5 h-8 w-auto sm:h-12" fill="none">
          <g stroke="#fff" strokeLinecap="round">
            <path d="M31 3C50 6 62 25 53 48" strokeWidth="4" />
            <path d="M39 1C54 4 63 15 63 30" strokeWidth="2" />
            <path d="M3 27C12 33 20 27 28 20C34 15 39 19 45 24" strokeWidth="5" />
            <path d="M28 22C33 33 42 44 53 49" strokeWidth="6" />
            <path d="M27 35C22 39 27 43 33 45C37 47 36 50 37 53" strokeWidth="5" />
          </g>
          <circle cx="20" cy="13" r="5" fill="#fff" />
        </svg>
        <span className="text-[#C62828]">ttude!</span>
      </span>
      <span
        aria-hidden="true"
        className="mt-0.5 self-end text-[8px] leading-none tracking-wide text-white sm:text-[11px]"
      >
        Your Path to Better Health
      </span>
    </Link>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M11 18h2" strokeLinecap="round" />
    </svg>
  );
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;

    const toggle = toggleRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key !== "Tab" || !panelRef.current) return;

      // Keep keyboard focus inside the open menu.
      const items = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>("a[href], button"),
      ).filter((item) => item.offsetParent !== null);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      toggle?.focus();
    };
  }, [open]);

  const linkColor = (href: string) =>
    pathname === href ? "text-[#FF4444]" : "text-white hover:text-[#FF6B6B]";

  const menuItem = (href: string) =>
    `block border-b border-white/10 py-2.5 text-sm font-semibold uppercase tracking-wide transition-colors ${linkColor(href)} ${focusRing}`;

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#091405]">
        <div className="mx-auto flex h-[6.25rem] max-w-7xl items-center justify-between gap-4 px-4 sm:h-24 sm:px-6 lg:h-28">
          <Logo />

          <div className="flex items-center gap-3 sm:gap-5 2xl:gap-8">
            <nav aria-label="Main" className="hidden items-center gap-6 lg:flex xl:gap-10">
              {MAIN_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={pathname === link.href ? "page" : undefined}
                  className={`whitespace-nowrap text-sm font-semibold uppercase transition-colors ${linkColor(link.href)} ${focusRing}`}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <Link
              href="/#download"
              className={`hidden items-center gap-2 whitespace-nowrap rounded-sm bg-[#C62828] px-5 py-3 text-sm font-bold uppercase text-white transition-colors hover:bg-[#A91F1F] md:flex ${focusRing}`}
            >
              <PhoneIcon />
              Get the app
            </Link>

            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-expanded={open}
              aria-controls="side-menu"
              className={`rounded-md p-2.5 text-white hover:text-[#FF6B6B] ${focusRing}`}
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Subtle dimmed backdrop so the page stays visible behind the menu */}
      <div
        aria-hidden="true"
        onClick={close}
        className={`fixed inset-0 z-50 bg-black/35 backdrop-blur-[1px] transition-opacity duration-200 ${
          open ? "visible opacity-100" : "pointer-events-none invisible opacity-0"
        }`}
      />

      <div
        ref={panelRef}
        id="side-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className={`fixed right-3 top-3 z-[60] flex max-h-[calc(100dvh-1.5rem)] w-64 flex-col overflow-y-auto rounded-xl border border-white/15 bg-gradient-to-br from-[#2F5D20] via-[#172C10] to-[#091405] shadow-2xl transition-[transform,opacity,visibility] duration-200 motion-reduce:transition-none sm:right-5 sm:top-4 sm:w-72 ${
          open ? "visible translate-x-0 opacity-100" : "pointer-events-none invisible translate-x-4 opacity-0"
        }`}
      >
        <div className="flex justify-end border-b border-white/10 px-3 py-2">
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="Close menu"
            className={`rounded-md p-1.5 text-white hover:text-[#FF6B6B] ${focusRing}`}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <nav aria-label="Menu" className="px-5 pb-5 pt-2">
          {/* Shown here only when the top bar has no room for them */}
          <div className="lg:hidden">
            <Link href="/#download" onClick={close} className={`md:hidden ${menuItem("/#download")}`}>
              Get the app
            </Link>
            {MAIN_LINKS.map((link) => (
              <Link key={link.href} href={link.href} onClick={close} className={menuItem(link.href)}>
                {link.label}
              </Link>
            ))}
          </div>

          {MENU_LINKS.map((link) => (
            <Link key={link.href} href={link.href} onClick={close} className={menuItem(link.href)}>
              {link.label}
            </Link>
          ))}

          <div>
            <a
              href={`${APP_URL}/login`}
              target="_blank"
              rel="noopener noreferrer"
              className={menuItem("/login")}
            >
              Log in
            </a>
            <a
              href={`${APP_URL}/signup`}
              target="_blank"
              rel="noopener noreferrer"
              className={menuItem("/signup")}
            >
              Sign up
            </a>
          </div>

          <Link
            href="/#contact"
            onClick={close}
            className={`mt-4 block rounded-md bg-[#C62828] py-2.5 text-center text-xs font-bold uppercase tracking-wide text-white hover:bg-[#A91F1F] sm:text-sm ${focusRing}`}
          >
            Book appointment
          </Link>
        </nav>
      </div>
    </>
  );
}