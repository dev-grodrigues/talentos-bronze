"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSessionForUser, destroyCurrentSession } from "@/lib/auth";
import { checkRateLimit, getRequestIp } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe sua senha."),
});

export interface LoginState {
  error: string | null;
}

const FIFTEEN_MINUTES_MS = 15 * 60_000;

export async function loginAction(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const ip = await getRequestIp();
  const ipLimit = checkRateLimit(`login:ip:${ip}`, 10, FIFTEEN_MINUTES_MS);
  if (!ipLimit.allowed) {
    return {
      error: `Muitas tentativas de login. Aguarde ${Math.ceil(ipLimit.retryAfterSeconds / 60)} min e tente novamente.`,
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revise os dados." };
  }

  const email = parsed.data.email.toLowerCase();
  const emailLimit = checkRateLimit(`login:email:${email}`, 6, FIFTEEN_MINUTES_MS);
  if (!emailLimit.allowed) {
    return {
      error: "Muitas tentativas para este e-mail. Aguarde alguns minutos e tente novamente.",
    };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, active: true },
  });

  if (!user || !user.active) {
    return { error: "E-mail ou senha incorretos." };
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    return { error: "E-mail ou senha incorretos." };
  }

  await createSessionForUser(user.id);
  redirect("/agenda");
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  redirect("/login");
}
