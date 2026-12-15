"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertStaffAction, safeStaffActionError } from "@/lib/auth";
import type { WaitlistStatus } from "@/generated/prisma/enums";

const statusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["WAITING", "NOTIFIED", "BOOKED", "EXPIRED", "CANCELLED"]),
});

export async function updateWaitlistStatusAction(
  id: string,
  status: WaitlistStatus
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN", "RECEPTION"]);
    const parsed = statusSchema.safeParse({ id, status });
    if (!parsed.success) return { ok: false, error: "Status inválido." };

    await prisma.waitlistEntry.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        notifiedAt: parsed.data.status === "NOTIFIED" ? new Date() : undefined,
      },
    });

    revalidatePath("/lista-espera");
    revalidatePath("/dashboards");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: safeStaffActionError(err, "Erro ao atualizar lista de espera."),
    };
  }
}
