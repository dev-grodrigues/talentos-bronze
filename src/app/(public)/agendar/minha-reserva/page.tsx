import type { Metadata } from "next";
import { ManageBookingView } from "./ManageBookingView";

export const metadata: Metadata = {
  title: "Minha reserva — Talentos Bronze",
  description: "Consulte, remarque ou cancele seu agendamento na Talentos Bronze.",
};

export default function MinhaReservaPage() {
  return <ManageBookingView />;
}
