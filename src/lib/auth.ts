import "server-only";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import type { StaffRole } from "@/generated/prisma/enums";

export const SESSION_COOKIE_NAME = "tb_session";
const SESSION_TTL_DAYS = 14;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function createSessionForUser(userId: string): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000);

  const reqHeaders = await headers();
  const forwarded = reqHeaders.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0]?.trim() : reqHeaders.get("x-real-ip");
  const userAgent = reqHeaders.get("user-agent");

  await prisma.$transaction([
    prisma.session.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        ip: ip ?? null,
        userAgent: userAgent?.slice(0, 300) ?? null,
      },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    }),
  ]);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashToken(rawToken) },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      user: {
        select: { id: true, name: true, email: true, role: true, active: true },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || !session.user.active) {
    return null;
  }

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  };
}

export async function requireStaffUser(allowedRoles?: StaffRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect("/agenda");
  }
  return user;
}

export class StaffActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StaffActionError";
  }
}

export function safeStaffActionError(err: unknown, fallback: string): string {
  if (err instanceof StaffActionError) return err.message;
  console.error("[staff-action-error]", err);
  return fallback;
}

export async function assertStaffAction(allowedRoles?: StaffRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new StaffActionError("Sessão expirada. Faça login novamente.");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new StaffActionError("Seu perfil não tem permissão para esta ação.");
  }
  return user;
}
