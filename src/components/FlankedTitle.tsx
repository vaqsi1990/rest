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
    <div className="flex max-w-full items-center justify-center gap-4 sm:gap-8">
      <Flourish className="hidden shrink-0 sm:block" />
      <Tag className={`max-w-full break-words font-sans font-light uppercase text-champagne-light [text-wrap:balance] ${className}`}>
        {children}
      </Tag>
      <Flourish className="hidden shrink-0 sm:block" />
    </div>
  );
}
