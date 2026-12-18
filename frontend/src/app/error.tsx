"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] unhandled error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl px-6 py-24 text-center flex flex-col gap-6">
      <h1 className="font-display text-6xl text-[var(--color-clay)]">۵۰۰</h1>
      <p className="font-display text-2xl">مشکلی در بارگذاری این صفحه پیش آمد.</p>
      <p className="text-[var(--text-muted)] leading-8">
        لطفاً دوباره تلاش کنید. اگر مشکل ادامه داشت، کمی بعد سر بزنید.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
        <button
          onClick={reset}
          className="bg-[var(--accent)] text-[var(--color-ink)] px-6 py-3 rounded-[var(--radius-control)] hover:bg-[var(--accent-strong)] transition-colors"
        >
          تلاش دوباره
        </button>
        <Link
          href="/"
          className="text-[var(--link)] hover:text-[var(--link-strong)] underline underline-offset-4"
        >
          بازگشت به خانه
        </Link>
      </div>
    </div>
  );
}
