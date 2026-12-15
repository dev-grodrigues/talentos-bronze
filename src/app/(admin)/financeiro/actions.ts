"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertStaffAction, safeStaffActionError } from "@/lib/auth";

const recordPaymentSchema = z.object({
  appointmentId: z.string().min(1),
  amountCents: z.number().int().min(1, "Informe um valor maior que zero."),
  method: z.enum(["PIX", "CREDIT_CARD", "DEBIT_CARD", "CASH"]),
  kind: z.enum(["DEPOSIT", "FULL", "BALANCE"]),
  status: z.enum(["PAID", "PENDING"]),
  notes: z.string().trim().max(240).optional(),
});

export async function recordPaymentAction(
  raw: z.input<typeof recordPaymentSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN", "RECEPTION"]);
    const parsed = recordPaymentSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise os dados." };
    }

    const apt = await prisma.appointment.findUnique({
      where: { id: parsed.data.appointmentId },
      select: { id: true, clientId: true, status: true },
    });
    if (!apt) return { ok: false, error: "Agendamento não encontrado." };

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          clientId: apt.clientId,
          appointmentId: apt.id,
          amountCents: parsed.data.amountCents,
          method: parsed.data.method,
          kind: parsed.data.kind,
          status: parsed.data.status,
          paidAt: parsed.data.status === "PAID" ? now : null,
          receivedById: parsed.data.status === "PAID" ? user.id : null,
          notes: parsed.data.notes || null,
        },
      });

      // Se estava PENDING esperando sinal e o pagamento foi recebido, confirma automaticamente
      if (apt.status === "PENDING" && parsed.data.status === "PAID") {
        await tx.appointment.update({
          where: { id: apt.id },
          data: { status: "CONFIRMED", confirmedAt: now },
        });
      }
    });

    revalidatePath("/financeiro");
    revalidatePath("/agenda");
    revalidatePath("/dashboards");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao registrar pagamento.") };
  }
}

export async function markPaymentPaidAction(
  paymentId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN", "RECEPTION"]);
    await prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: "PAID",
        paidAt: new Date(),
        receivedById: user.id,
      },
    });
    revalidatePath("/financeiro");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao dar baixa.") };
  }
}

const expenseSchema = z.object({
  description: z.string().trim().min(2, "Descreva a despesa.").max(160),
  category: z.string().trim().min(2, "Informe a categoria.").max(60),
  amountCents: z.number().int().min(1, "Informe o valor."),
  method: z.enum(["PIX", "CREDIT_CARD", "DEBIT_CARD", "CASH"]).optional(),
});

export async function createExpenseAction(
  raw: z.input<typeof expenseSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN"]);
    const parsed = expenseSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
    }

    await prisma.expense.create({
      data: {
        description: parsed.data.description,
        category: parsed.data.category,
        amountCents: parsed.data.amountCents,
        method: parsed.data.method ?? "PIX",
        paidAt: new Date(),
        createdById: user.id,
      },
    });

    revalidatePath("/financeiro");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao lançar despesa.") };
  }
}
