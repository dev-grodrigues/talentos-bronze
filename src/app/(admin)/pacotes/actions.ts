"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertStaffAction, safeStaffActionError } from "@/lib/auth";

const createPackageSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do pacote.").max(80),
  description: z.string().trim().max(240).optional(),
  sessions: z.number().int().min(2, "Mínimo de 2 sessões.").max(50),
  validityDays: z.number().int().min(7).max(365),
  priceCents: z.number().int().min(100, "Informe o preço do pacote."),
  serviceIds: z.array(z.string().min(1)),
});

export async function createPackageModelAction(
  raw: z.input<typeof createPackageSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    const parsed = createPackageSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
    }

    await prisma.package.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description || null,
        sessions: parsed.data.sessions,
        validityDays: parsed.data.validityDays,
        priceCents: parsed.data.priceCents,
        services: {
          create: parsed.data.serviceIds.map((serviceId) => ({ serviceId })),
        },
      },
    });

    revalidatePath("/pacotes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao criar pacote.") };
  }
}

export async function togglePackageActiveAction(
  id: string,
  active: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    await prisma.package.update({ where: { id }, data: { active } });
    revalidatePath("/pacotes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao atualizar pacote.") };
  }
}

const sellPackageSchema = z.object({
  clientId: z.string().min(1, "Selecione a cliente."),
  packageId: z.string().min(1, "Selecione o pacote."),
  paymentMethod: z.enum(["PIX", "CREDIT_CARD", "DEBIT_CARD", "CASH"]),
  paidNow: z.boolean(),
});

export async function sellPackageToClientAction(
  raw: z.input<typeof sellPackageSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN", "RECEPTION"]);
    const parsed = sellPackageSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise os dados." };
    }

    const pkg = await prisma.package.findUnique({
      where: { id: parsed.data.packageId },
    });
    if (!pkg || !pkg.active) {
      return { ok: false, error: "Pacote não encontrado ou inativo." };
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + pkg.validityDays * 86_400_000);

    await prisma.$transaction(async (tx) => {
      const clientPkg = await tx.clientPackage.create({
        data: {
          clientId: parsed.data.clientId,
          packageId: pkg.id,
          sessionsTotal: pkg.sessions,
          sessionsRemaining: pkg.sessions,
          expiresAt,
          pricePaidCents: pkg.priceCents,
          status: "ACTIVE",
        },
      });

      await tx.payment.create({
        data: {
          clientId: parsed.data.clientId,
          clientPackageId: clientPkg.id,
          amountCents: pkg.priceCents,
          method: parsed.data.paymentMethod,
          kind: "PACKAGE_PURCHASE",
          status: parsed.data.paidNow ? "PAID" : "PENDING",
          paidAt: parsed.data.paidNow ? now : null,
          receivedById: parsed.data.paidNow ? user.id : null,
          notes: `Venda de pacote: ${pkg.name}`,
        },
      });
    });

    revalidatePath("/pacotes");
    revalidatePath("/financeiro");
    revalidatePath("/clientes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao vender pacote.") };
  }
}
