"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

type StatusState =
  | { type: "idle" }
  | { type: "success" }
  | { type: "error"; message: string };

const QUICK_PARTY_SIZES = ["2", "4", "6", "8"] as const;

export function ReservationModal({ onClose }: { onClose: () => void }) {
  const locale = useLocale();
  const t = useTranslations("Reservation");
  const [guestName, setGuestName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState("2");
  const [reservationDate, setReservationDate] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<StatusState>({ type: "idle" });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus({ type: "idle" });
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName,
          email,
          phone,
          guests: Number(guests),
          reservationDate,
          notes,
          locale,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (response.status === 503 && data?.error === "database_not_configured") {
        setStatus({ type: "error", message: t("errorDbNotConfigured") });
        return;
      }

      if (response.status === 403 && data?.error === "reservations_closed") {
        setStatus({
          type: "error",
          message:
            locale === "ka"
              ? "ონლაინ ჯავშნები დროებით შეჩერებულია. გთხოვთ დაგვიკავშირდეთ ტელეფონით."
              : locale === "ru"
                ? "Онлайн-бронирование временно приостановлено. Пожалуйста, позвоните нам."
                : "Online reservations are temporarily paused. Please call us directly.",
        });
        return;
      }

      if (response.status === 400) {
        setStatus({ type: "error", message: t("errorValidation") });
        return;
      }

      if (!response.ok) {
        setStatus({ type: "error", message: t("errorGeneric") });
        return;
      }

      setStatus({ type: "success" });
      setGuestName("");
      setEmail("");
      setPhone("");
      setGuests("2");
      setReservationDate("");
      setNotes("");
    } catch {
      setStatus({ type: "error", message: t("errorGeneric") });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-modal-title"
        className="animate-modal-in relative max-h-[90svh] w-full max-w-2xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-[0_32px_90px_rgba(0,0,0,0.75)] sm:p-10"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("closeLabel")}
          className="absolute top-5 right-5 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 transition-colors hover:border-champagne hover:text-champagne-light"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="square"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <div className="pr-10 text-center sm:pr-0">
          <p className="script-eyebrow text-2xl sm:text-3xl">{t("eyebrow")}</p>
          <h2
            id="reservation-modal-title"
            className="mt-2 font-serif text-3xl font-light text-ivory sm:text-4xl"
          >
            {t("title")}
          </h2>
          <p className="mx-auto mt-3 max-w-md text-[15px] font-light leading-relaxed text-ivory/80">
            {t("subtitle")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8">
          <div className="mb-8">
            <span className="mb-2.5 block text-xs uppercase tracking-[0.2em] text-champagne">
              {t("quickGuestsLabel")}
            </span>
            <div className="flex flex-wrap gap-3">
              {QUICK_PARTY_SIZES.map((size) => {
                const active = guests === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setGuests(size)}
                    className={`h-11 w-11 cursor-pointer rounded-[6px] border font-serif text-lg transition-colors duration-300 ${
                      active
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/30 text-ivory/80 hover:border-champagne"
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="guestName"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("nameLabel")}
              </label>
              <input
                id="guestName"
                type="text"
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder={t("namePlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("emailLabel")}
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("emailPlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="phone"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("phoneLabel")}
              </label>
              <input
                id="phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t("phonePlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="guests"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("guestsLabel")}
              </label>
              <input
                id="guests"
                type="number"
                min={1}
                max={20}
                required
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="reservationDate"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("dateLabel")}
              </label>
              <input
                id="reservationDate"
                type="datetime-local"
                required
                value={reservationDate}
                onChange={(e) => setReservationDate(e.target.value)}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors focus:border-champagne"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="notes"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("notesLabel")}
              </label>
              <textarea
                id="notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("notesPlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>
          </div>

          {status.type === "success" && (
            <p className="mt-6 rounded-[6px] border border-champagne/40 px-5 py-4 text-center font-serif italic text-lg text-champagne-light">
              {t("success")}
            </p>
          )}

          {status.type === "error" && (
            <p className="mt-6 rounded-[6px] border border-red-300/30 px-5 py-4 text-center text-sm text-red-200/90">
              {status.message}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-lux-solid mx-auto mt-8 flex w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isSubmitting ? t("submitting") : t("submit")}
          </button>
        </form>

        <div className="mt-8 border-t border-champagne/15 pt-6 text-center">
          <p className="text-sm font-light text-ivory/75">
            {t("conciergeNote")}
          </p>
          <p className="mt-2 font-serif text-2xl font-light text-champagne-light">
            {t("phoneDisplay")}
          </p>
          <p className="mt-1 text-xs uppercase tracking-[0.22em] text-ivory-dim">
            {t("hoursDisplay")}
          </p>
        </div>
      </div>
    </div>
  );
}
