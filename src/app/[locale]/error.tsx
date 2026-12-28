"use client";

import Link from "next/link";

export default function LocaleError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-noir px-4 py-12 text-ivory">
      <div className="w-full max-w-md rounded-[6px] border border-champagne/25 bg-noir-2 p-8 text-center shadow-[0_32px_90px_rgba(0,0,0,0.75)] sm:p-10">
        <span className="mx-auto block h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/40" />
        <h1 className="mt-6 font-serif text-3xl font-light text-ivory sm:text-4xl">
          Something Went Wrong
        </h1>
        <p className="mt-3 text-sm font-light leading-relaxed text-ivory/75">
          An unexpected error occurred while loading this page. Please try again.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="btn-lux-solid cursor-pointer"
          >
            Try Again
          </button>
          <Link href="/" className="btn-lux">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
