"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

const ReservationModal = dynamic(
  () => import("./ReservationForm").then((m) => m.ReservationModal),
  { ssr: false }
);

export type ReservationPublicConfig = {
  restaurantName: string;
  phone: string;
  hoursEn: string;
  hoursKa: string;
  hoursRu: string;
  openingHour: number;
  closingHour: number;
  maxPartySize: number;
  reservationsOpen: boolean;
};

type ReservationModalContextValue = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  settings: ReservationPublicConfig;
};

const ReservationModalContext =
  createContext<ReservationModalContextValue | null>(null);

export function ReservationModalProvider({
  children,
  settings,
}: {
  children: ReactNode;
  settings: ReservationPublicConfig;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  return (
    <ReservationModalContext.Provider
      value={{ isOpen, open, close, settings }}
    >
      {children}
      {isOpen && <ReservationModal settings={settings} onClose={close} />}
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
