"use client";

import type { ReactNode } from "react";
import { useReservationModal } from "./ReservationModalProvider";

export function ReserveButton({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const { open } = useReservationModal();

  return (
    <button type="button" onClick={open} className={className}>
      {children}
    </button>
  );
}
