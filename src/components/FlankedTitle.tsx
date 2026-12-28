import type { ReactNode } from "react";
import { Flourish } from "./Flourish";

export function FlankedTitle({
  as = "h2",
  children,
  className = "",
}: {
  as?: "h1" | "h2" | "h3";
  children: ReactNode;
  className?: string;
}) {
  const Tag = as;

  return (
    <div className="flex items-center justify-center gap-5 sm:gap-8">
      <Flourish className="hidden shrink-0 sm:block" />
      <Tag className={`font-sans font-light uppercase text-champagne-light ${className}`}>
        {children}
      </Tag>
      <Flourish className="hidden shrink-0 sm:block" />
    </div>
  );
}
