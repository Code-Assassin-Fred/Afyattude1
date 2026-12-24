"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Exo_2 } from "next/font/google";
import { useEffect, useRef, useState } from "react";

const logoFont = Exo_2({ subsets: ["latin"], weight: "900", style: "italic" });

// Change this if the web app lives on a different domain.
const APP_URL = "https://app.afyattude.org";

const MAIN_LINKS = [
  { label: "How it works", href: "/how-it-works" },
  { label: "Our method", href: "/method" },
  { label: "About", href: "/founder" },
];

const MENU_LINKS = [
  { label: "Contact", href: "/contact" },
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F2851F]";

function Logo() {
  return (
    <Link
      href="/"
      aria-label="Afyattude home"
      className={`${logoFont.className} flex shrink-0 flex-col ${focusRing}`}
    >
      <span aria-hidden="true" className="flex items-end text-3xl leading-none sm:text-4xl">
        <span className="text-[#48A915]">Afy</span>
        {/* The running figure stands in for the "a" */}
        <svg viewBox="0 0 64 56" className="mx-0.5 h-10 w-auto sm:h-12" fill="none">
          <g stroke="#fff" strokeLinecap="round">
            <path d="M31 3C50 6 62 25 53 48" strokeWidth="4" />
            <path d="M39 1C54 4 63 15 63 30" strokeWidth="2" />
            <path d="M3 27C12 33 20 27 28 20C34 15 39 19 45 24" strokeWidth="5" />
            <path d="M28 22C33 33 42 44 53 49" strokeWidth="6" />
            <path d="M27 35C22 39 27 43 33 45C37 47 36 50 37 53" strokeWidth="5" />
          </g>
          <circle cx="20" cy="13" r="5" fill="#fff" />
        </svg>
        <span className="text-[#F2851F]">ttude!</span>
      </span>
      <span
        aria-hidden="true"
        className="mt-0.5 self-end text-[9px] leading-none tracking-wide text-white sm:text-[11px]"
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
      const first = items.at(0);
      const last = items.at(-1);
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
    pathname === href ? "text-[#F2851F]" : "text-white hover:text-[#F2851F]";

  const menuItem = (href: string) =>
    `block border-b border-[#42523B] py-5 text-lg font-bold uppercase transition-colors ${linkColor(href)} ${focusRing}`;

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#091405]">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-24">
          <Logo />

          <div className="flex items-center gap-3 sm:gap-5 2xl:gap-8">
            <nav aria-label="Main" className="hidden items-center gap-6 xl:flex 2xl:gap-8">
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
              href="/download"
              className={`hidden items-center gap-2 whitespace-nowrap rounded-md border border-[#F2851F] px-4 py-2.5 text-sm font-semibold uppercase text-white transition-colors hover:bg-[#55310E] xl:flex ${focusRing}`}
            >
              <PhoneIcon />
              Get the app
            </Link>

            <div className="hidden whitespace-nowrap text-sm font-semibold uppercase text-white xl:block">
              <a href={`${APP_URL}/login`} className={`hover:text-[#F2851F] ${focusRing}`}>
                Log in
              </a>
              <span className="mx-1.5 text-[#F2851F]">/</span>
              <a href={`${APP_URL}/signup`} className={`hover:text-[#F2851F] ${focusRing}`}>
                Sign up
              </a>
            </div>

            <Link
              href="/contact"
              className={`hidden whitespace-nowrap rounded-md bg-[#F2851F] px-5 py-3 text-sm font-bold uppercase text-[#091405] transition-colors hover:bg-[#ff9a3d] md:block ${focusRing}`}
            >
              Contact us
            </Link>

            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-expanded={open}
              aria-controls="side-menu"
              className={`rounded-md p-2 text-white hover:text-[#F2851F] ${focusRing}`}
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Dimmed page behind the menu */}
      <div
        aria-hidden="true"
        onClick={close}
        className={`fixed inset-0 z-50 bg-[#172018] transition-[visibility] duration-300 ${
          open ? "visible" : "invisible"
        }`}
      />

      <div
        ref={panelRef}
        id="side-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className={`fixed right-0 top-0 z-50 flex h-dvh w-full max-w-sm flex-col overflow-y-auto bg-[#172C10] shadow-2xl transition-[translate,visibility] duration-300 motion-reduce:transition-none ${
          open ? "visible translate-x-0" : "invisible translate-x-full"
        }`}
      >
        <div className="flex justify-end border-b border-[#42523B] p-4">
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="Close menu"
            className={`rounded-md p-2 text-white hover:text-[#F2851F] ${focusRing}`}
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <nav aria-label="Menu" className="px-8 py-4">
          {/* Shown here only when the top bar has no room for them */}
          <div className="xl:hidden">
            <Link href="/download" onClick={close} className={menuItem("/download")}>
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

          <div className="xl:hidden">
            <a href={`${APP_URL}/login`} className={menuItem("/login")}>
              Log in
            </a>
            <a href={`${APP_URL}/signup`} className={menuItem("/signup")}>
              Sign up
            </a>
          </div>

          <Link
            href="/contact"
            onClick={close}
            className={`mt-8 block rounded-md bg-[#F2851F] py-4 text-center text-base font-bold uppercase text-[#091405] hover:bg-[#ff9a3d] ${focusRing}`}
          >
            Contact us
          </Link>
        </nav>
      </div>
    </>
  );
}