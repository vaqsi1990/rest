export function Ornament({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center gap-4 ${className}`}
      aria-hidden="true"
    >
      <span className="h-px w-12 bg-champagne/40" />
      <span className="h-1.5 w-1.5 rotate-45 border border-champagne/70" />
      <span className="h-px w-12 bg-champagne/40" />
    </div>
  );
}
