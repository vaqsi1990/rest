"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { ReservationModal } from "./ReservationForm";

type ReservationModalContextValue = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
};

const ReservationModalContext =
  createContext<ReservationModalContextValue | null>(null);

export function ReservationModalProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  return (
    <ReservationModalContext.Provider value={{ isOpen, open, close }}>
      {children}
      {isOpen && <ReservationModal onClose={close} />}
    </ReservationModalContext.Provider>
  );
}

export function useReservationModal() {
  const ctx = useContext(ReservationModalContext);
  if (!ctx) {
    throw new Error(
      "useReservationModal must be used inside ReservationModalProvider"
    );
  }
  return ctx;
}
