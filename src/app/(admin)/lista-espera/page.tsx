import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { requireStaffUser } from "@/lib/auth";
import { formatDateBR } from "@/lib/formatters";
import { dbDateToIsoDate, describeIsoDate } from "@/lib/time";
import { WaitlistView, type WaitlistItemDTO } from "./WaitlistView";

export default async function ListaEsperaPage() {
  await connection();
  await requireStaffUser(["ADMIN", "RECEPTION"]);

  const [entries, template] = await Promise.all([
    prisma.waitlistEntry.findMany({
      orderBy: [{ localDate: "asc" }, { createdAt: "asc" }],
      take: 150,
      include: {
        client: { select: { name: true, phone: true } },
        service: { select: { name: true } },
        sunShift: { select: { name: true } },
      },
    }),
    prisma.messageTemplate.findUnique({
      where: {
        key_channel: { key: "WAITLIST_SLOT_AVAILABLE", channel: "WHATSAPP" },
      },
    }),
  ]);

  const baseBody =
    template?.body ??
    "Oi, {{nome}}! Abriu uma vaga para {{servico}} em {{data}} ({{turno}}). Corre para garantir: {{link}}";

  const items: WaitlistItemDTO[] = entries.map((e) => {
    const dateBr = describeIsoDate(dbDateToIsoDate(e.localDate)).br;
    const shiftLabel = e.sunShift?.name ?? "Horário livre";
    const firstName = e.client.name.split(" ")[0];
    const msg = baseBody
      .replaceAll("{{nome}}", firstName)
      .replaceAll("{{servico}}", e.service.name)
      .replaceAll("{{data}}", dateBr)
      .replaceAll("{{turno}}", shiftLabel)
      .replaceAll("{{link}}", "(link de agendamento do estúdio)");

    return {
      id: e.id,
      status: e.status,
      dateBr,
      serviceName: e.service.name,
      shiftLabel,
      clientName: e.client.name,
      clientPhone: e.client.phone,
      whatsappUrl: `https://wa.me/${e.client.phone.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`,
      createdAtBr: formatDateBR(e.createdAt),
    };
  });

  return <WaitlistView items={items} />;
}
