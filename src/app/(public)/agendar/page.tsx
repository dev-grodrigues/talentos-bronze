import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getBookingPageData } from "@/lib/booking/queries";
import { BookingFlow } from "./BookingFlow";

export const metadata: Metadata = {
  title: "Agendar horário — Talentos Bronze",
  description:
    "Agende seu bronze natural, bronze na máquina, turbo, intense ou banho de lua em Camaçari, BA.",
};

async function BookingLoader() {
  await connection();
  const data = await getBookingPageData();
  return <BookingFlow data={data} />;
}

function BookingSkeleton() {
  return (
    <div className="min-h-screen flex flex-col bg-surface-light">
      <div className="bg-terra px-5 py-8">
        <div className="mx-auto max-w-5xl flex flex-col gap-5">
          <div className="h-8 w-56 rounded bg-text-on-dark/20 animate-pulse" />
          <div className="grid grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-5 rounded bg-text-on-dark/15 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-5xl px-5 py-10 flex flex-col gap-4">
        <div className="h-9 w-72 rounded bg-sand/50 animate-pulse" />
        <div className="h-24 w-full rounded bg-cream animate-pulse" />
        <div className="h-24 w-full rounded bg-cream animate-pulse" />
        <div className="h-24 w-full rounded bg-cream animate-pulse" />
      </div>
    </div>
  );
}

export default function AgendarPage() {
  return (
    <Suspense fallback={<BookingSkeleton />}>
      <BookingLoader />
    </Suspense>
  );
}
