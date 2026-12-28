import Link from "next/link";

export default function LocaleNotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-noir px-4 py-12 text-ivory">
      <div className="w-full max-w-md rounded-[6px] border border-champagne/25 bg-noir-2 p-8 text-center shadow-[0_32px_90px_rgba(0,0,0,0.75)] sm:p-10">
        <p className="eyebrow">404</p>
        <h1 className="mt-4 font-serif text-3xl font-light text-ivory sm:text-4xl">
          Page Not Found
        </h1>
        <p className="mt-3 text-sm font-light leading-relaxed text-ivory/75">
          The page you are looking for does not exist or has been moved.
        </p>
        <div className="mt-8 flex justify-center">
          <Link href="/" className="btn-lux">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
