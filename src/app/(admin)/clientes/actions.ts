"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertStaffAction, safeStaffActionError } from "@/lib/auth";
import { normalizeBrPhone } from "@/lib/phone";

const createClientSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome completo.").max(120),
  phone: z.string().trim().min(10, "Informe o WhatsApp com DDD."),
  email: z.string().trim().email("E-mail inválido.").optional().or(z.literal("")),
  instagram: z.string().trim().max(60).optional(),
});

export async function createClientAction(
  raw: z.input<typeof createClientSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN", "RECEPTION"]);
    const parsed = createClientSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise os dados." };
    }

    const phone = normalizeBrPhone(parsed.data.phone);
    if (!phone) {
      return { ok: false, error: "WhatsApp inválido. Informe DDD + número." };
    }

    const existing = await prisma.client.findUnique({ where: { phone } });
    if (existing) {
      return { ok: false, error: `Já existe uma cliente cadastrada com este WhatsApp (${existing.name}).` };
    }

    await prisma.client.create({
      data: {
        name: parsed.data.name,
        phone,
        email: parsed.data.email || null,
        instagram: parsed.data.instagram || null,
        source: "STAFF",
      },
    });

    revalidatePath("/clientes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao cadastrar cliente.") };
  }
}

export async function addClientNoteAction(
  clientId: string,
  body: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN", "RECEPTION"]);
    const clean = body.trim();
    if (clean.length < 2) {
      return { ok: false, error: "Escreva uma observação antes de salvar." };
    }

    await prisma.clientNote.create({
      data: {
        clientId,
        authorId: user.id,
        body: clean,
      },
    });

    revalidatePath("/clientes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao salvar observação.") };
  }
}
