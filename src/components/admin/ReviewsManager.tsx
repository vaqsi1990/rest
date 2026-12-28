"use client";

import type { GuestReviewRecord } from "@/lib/store";

export function ReviewsManager({
  reviews,
  onReviewsChange,
  onToast,
  onUnauthorized,
}: {
  reviews: GuestReviewRecord[];
  onReviewsChange: (next: GuestReviewRecord[]) => void;
  onToast: (type: "success" | "error", msg: string) => void;
  onUnauthorized: () => void;
}) {
  async function togglePublish(review: GuestReviewRecord) {
    const res = await fetch(`/api/admin/reviews/${review.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !review.isPublished }),
    });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    if (!res.ok) {
      onToast("error", "Could not update review.");
      return;
    }
    const d = (await res.json()) as { review: GuestReviewRecord };
    onReviewsChange(reviews.map((r) => (r.id === review.id ? d.review : r)));
    onToast(
      "success",
      d.review.isPublished
        ? "Review published to homepage."
        : "Review hidden from homepage."
    );
  }

  async function handleDelete(review: GuestReviewRecord) {
    if (!window.confirm("Delete this review permanently?")) return;
    const res = await fetch(`/api/admin/reviews/${review.id}`, {
      method: "DELETE",
    });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    if (!res.ok) {
      onToast("error", "Could not delete review.");
      return;
    }
    onReviewsChange(reviews.filter((r) => r.id !== review.id));
    onToast("success", "Review deleted.");
  }

  if (reviews.length === 0) {
    return (
      <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
        No guest feedback yet. Reviews submitted from table QR orders will appear here.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {reviews.map((r) => (
        <article
          key={r.id}
          className="flex flex-col justify-between gap-4 rounded-[6px] border border-champagne/20 bg-noir-2 p-6 sm:flex-row sm:items-center"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="tracking-[0.18em] text-champagne">
                {"★".repeat(r.rating)}
                {"☆".repeat(Math.max(0, 5 - r.rating))}
              </span>
              <span className="text-xs uppercase tracking-wider text-ivory-dim">
                Table {r.tableCode}
                {r.guestName ? ` · ${r.guestName}` : ""}
              </span>
              {r.isPublished && (
                <span className="rounded-[4px] border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-emerald-200">
                  Published
                </span>
              )}
            </div>
            {r.comment && (
              <p className="font-serif text-lg italic text-ivory/90">
                “{r.comment}”
              </p>
            )}
          </div>

          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => togglePublish(r)}
              className="cursor-pointer rounded-[6px] border border-champagne/35 px-3 py-1.5 text-xs uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir"
            >
              {r.isPublished ? "Unpublish" : "Publish"}
            </button>
            <button
              type="button"
              onClick={() => handleDelete(r)}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-1.5 text-xs uppercase tracking-wider text-red-200 hover:bg-red-500/10"
            >
              Delete
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
