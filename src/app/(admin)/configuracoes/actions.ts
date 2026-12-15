"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertStaffAction, safeStaffActionError } from "@/lib/auth";

const studioSettingsSchema = z.object({
  whatsappNumber: z.string().trim().min(10).max(20),
  instagram: z.string().trim().min(1).max(60),
  machineCleaningBufferMinutes: z.number().int().min(0).max(120),
  machineSlotStepMinutes: z.number().int().min(10).max(60),
  minBookingAdvanceMinutes: z.number().int().min(0).max(1440),
  maxBookingAdvanceDays: z.number().int().min(1).max(180),
  freeCancellationMinutes: z.number().int().min(0).max(2880),
  minHoursBetweenSessions: z.number().int().min(0).max(240),
  returnDiscountEnabled: z.boolean(),
  returnDiscountCents: z.number().int().min(0).max(100_000),
  returnDiscountDays: z.number().int().min(1).max(180),
});

export async function updateStudioSettingsAction(
  raw: z.input<typeof studioSettingsSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN"]);
    const parsed = studioSettingsSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise os valores." };
    }

    await prisma.studioSettings.update({
      where: { id: 1 },
      data: {
        ...parsed.data,
        updatedById: user.id,
      },
    });

    revalidatePath("/configuracoes");
    revalidatePath("/agendar");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao salvar regras.") };
  }
}

const serviceUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  priceCents: z.number().int().min(0).max(500_000),
  sunMinutes: z.number().int().min(0).max(360),
  machineMinutes: z.number().int().min(0).max(360),
  extraMinutes: z.number().int().min(0).max(240),
  isAddon: z.boolean(),
  active: z.boolean(),
});

export async function updateServiceAction(
  raw: z.input<typeof serviceUpdateSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    const parsed = serviceUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise o serviço." };
    }

    const { id, ...data } = parsed.data;
    await prisma.service.update({
      where: { id },
      data: {
        ...data,
        description: data.description || null,
      },
    });

    revalidatePath("/configuracoes");
    revalidatePath("/agendar");
    revalidatePath("/agenda");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao atualizar serviço.") };
  }
}

const machineSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(60),
  capacity: z.number().int().min(1).max(20),
  active: z.boolean(),
});

export async function saveMachineAction(
  raw: z.input<typeof machineSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    const parsed = machineSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
    }

    if (parsed.data.id) {
      await prisma.machine.update({
        where: { id: parsed.data.id },
        data: {
          name: parsed.data.name,
          capacity: parsed.data.capacity,
          active: parsed.data.active,
        },
      });
    } else {
      const count = await prisma.machine.count();
      await prisma.machine.create({
        data: {
          name: parsed.data.name,
          capacity: parsed.data.capacity,
          active: parsed.data.active,
          sortOrder: count + 1,
        },
      });
    }

    revalidatePath("/configuracoes");
    revalidatePath("/agendar");
    revalidatePath("/agenda");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao salvar máquina.") };
  }
}

const sunShiftSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(60),
  startsAt: z.number().int().min(0).max(1439),
  endsAt: z.number().int().min(1).max(1440),
  capacity: z.number().int().min(1).max(100),
  weekdays: z.array(z.number().int().min(0).max(6)),
  active: z.boolean(),
});

export async function updateSunShiftAction(
  raw: z.input<typeof sunShiftSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    const parsed = sunShiftSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
    }
    if (parsed.data.endsAt <= parsed.data.startsAt) {
      return { ok: false, error: "O fim do turno precisa ser depois do início." };
    }

    const { id, ...data } = parsed.data;
    await prisma.sunShift.update({ where: { id }, data });

    revalidatePath("/configuracoes");
    revalidatePath("/agendar");
    revalidatePath("/agenda");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao salvar turno de sol.") };
  }
}

const hoursSchema = z.array(
  z.object({
    weekday: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    opensAt: z.number().int().min(0).max(1439),
    closesAt: z.number().int().min(1).max(1440),
    breakStart: z.number().int().min(0).max(1439).nullable(),
    breakEnd: z.number().int().min(1).max(1440).nullable(),
  })
);

export async function updateBusinessHoursAction(
  raw: z.input<typeof hoursSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    const parsed = hoursSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: "Revise os horários de funcionamento." };
    }

    await prisma.$transaction(
      parsed.data.map((day) =>
        prisma.businessHours.upsert({
          where: { weekday: day.weekday },
          update: {
            isOpen: day.isOpen,
            opensAt: day.opensAt,
            closesAt: day.closesAt,
            breakStart: day.breakStart,
            breakEnd: day.breakEnd,
          },
          create: day,
        })
      )
    );

    revalidatePath("/configuracoes");
    revalidatePath("/agendar");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao salvar expediente.") };
  }
}

export async function updateMessageTemplateAction(
  id: string,
  body: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    if (body.trim().length < 5) {
      return { ok: false, error: "A mensagem não pode ficar vazia." };
    }
    await prisma.messageTemplate.update({
      where: { id },
      data: { body: body.trim() },
    });
    revalidatePath("/configuracoes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao salvar modelo.") };
  }
}

const createStaffSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome.").max(80),
  email: z.string().trim().email("E-mail inválido."),
  password: z
    .string()
    .min(10, "A senha deve ter no mínimo 10 caracteres.")
    .regex(/[A-Za-z]/, "A senha deve conter ao menos uma letra.")
    .regex(/\d/, "A senha deve conter ao menos um número."),
  role: z.enum(["ADMIN", "RECEPTION", "PROFESSIONAL"]),
  commissionPercent: z.number().min(0).max(100),
});

export async function createStaffMemberAction(
  raw: z.input<typeof createStaffSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN"]);
    const parsed = createStaffSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise os dados." };
    }

    const email = parsed.data.email.toLowerCase();
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      return { ok: false, error: "Já existe um membro da equipe com este e-mail." };
    }

    await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash: await bcrypt.hash(parsed.data.password, 12),
        role: parsed.data.role,
        commissionPercent: parsed.data.commissionPercent,
      },
    });

    revalidatePath("/configuracoes");
    revalidatePath("/dashboards");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao adicionar membro.") };
  }
}

const updateStaffSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["ADMIN", "RECEPTION", "PROFESSIONAL"]),
  commissionPercent: z.number().min(0).max(100),
  active: z.boolean(),
});

export async function updateStaffMemberAction(
  raw: z.input<typeof updateStaffSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const actor = await assertStaffAction(["ADMIN"]);
    const parsed = updateStaffSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: "Dados inválidos." };
    }

    const removesAdmin =
      parsed.data.role !== "ADMIN" || parsed.data.active === false;

    if (removesAdmin) {
      if (parsed.data.id === actor.id) {
        return {
          ok: false,
          error: "Você não pode desativar ou remover o perfil de administração da própria conta.",
        };
      }
      const otherAdmins = await prisma.user.count({
        where: { role: "ADMIN", active: true, id: { not: parsed.data.id } },
      });
      if (otherAdmins === 0) {
        return {
          ok: false,
          error: "É obrigatório manter pelo menos um administrador ativo no sistema.",
        };
      }
    }

    await prisma.user.update({
      where: { id: parsed.data.id },
      data: {
        role: parsed.data.role,
        commissionPercent: parsed.data.commissionPercent,
        active: parsed.data.active,
      },
    });

    revalidatePath("/configuracoes");
    revalidatePath("/dashboards");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: safeStaffActionError(err, "Erro ao atualizar membro.") };
  }
}
