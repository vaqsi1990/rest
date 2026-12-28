export function Flourish({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 10"
      fill="none"
      className={`h-2.5 w-12 text-champagne/70 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M0 2 L24 8 L48 2 M0 8 L24 2 L48 8"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}
