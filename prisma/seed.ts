/**
 * Seed inicial — valores provisórios do briefing (seção 11).
 * Idempotente: pode ser executado várias vezes sem duplicar dados.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

/** "07:30" -> 450 */
const hm = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};

async function seedSettings() {
  await prisma.studioSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      machineCleaningBufferMinutes: 10,
      machineSlotStepMinutes: 30,
      minBookingAdvanceMinutes: 120, // 2 h
      freeCancellationMinutes: 240, // 4 h
      minHoursBetweenSessions: 48,
      returnDiscountEnabled: true,
      returnDiscountCents: 2000, // R$ 20,00
      returnDiscountDays: 20,
      rainRescheduleFree: true,
      rainRescheduleLimit: null,
    },
  });

  // Provisório: seg–sáb 07:00–19:00, domingo fechado
  for (let weekday = 0; weekday <= 6; weekday++) {
    const isOpen = weekday !== 0;
    await prisma.businessHours.upsert({
      where: { weekday },
      update: {},
      create: {
        weekday,
        isOpen,
        opensAt: hm("07:00"),
        closesAt: hm("19:00"),
        breakStart: null,
        breakEnd: null,
      },
    });
  }
}

async function seedResources() {
  const machineCount = await prisma.machine.count();
  if (machineCount === 0) {
    await prisma.machine.create({
      data: { name: "Máquina 1", capacity: 1, sortOrder: 1 },
    });
  }

  const shiftCount = await prisma.sunShift.count();
  if (shiftCount === 0) {
    await prisma.sunShift.create({
      data: {
        name: "Sol (diurno)",
        startsAt: hm("07:00"),
        endsAt: hm("17:00"),
        capacity: 4,
        weekdays: [1, 2, 3, 4, 5, 6],
        sortOrder: 1,
      },
    });
  }
}

async function seedServices() {
  const services = [
    {
      slug: "bronze-natural",
      name: "Bronze natural",
      description: "Feito no sol, com horário agendado.",
      type: "SUN" as const,
      priceCents: 9499,
      sunMinutes: 30,
      machineMinutes: 0,
      extraMinutes: 0,
      sortOrder: 1,
    },
    {
      slug: "bronze-maquina",
      name: "Bronze na máquina",
      description: "Lâmpadas UV, com horário agendado.",
      type: "MACHINE" as const,
      priceCents: 13999,
      sunMinutes: 0,
      machineMinutes: 30,
      extraMinutes: 0,
      sortOrder: 2,
    },
    {
      slug: "bronze-turbo",
      name: "Bronze turbo",
      description: "Sol completo + 20 min de máquina, pela manhã.",
      type: "COMBO" as const,
      priceCents: 12999,
      sunMinutes: 30,
      machineMinutes: 20,
      extraMinutes: 0,
      sortOrder: 3,
    },
    {
      slug: "bronze-intense",
      name: "Bronze intense",
      description: "Máquina completa + 20 min de sol, pela manhã.",
      type: "COMBO" as const,
      priceCents: 14999,
      sunMinutes: 20,
      machineMinutes: 30,
      extraMinutes: 0,
      sortOrder: 4,
    },
    {
      slug: "banho-de-lua",
      name: "Banho de lua",
      description: "Descoloração dos pelos. Adicional ou avulso.",
      type: "ADDON" as const,
      priceCents: 1999,
      sunMinutes: 0,
      machineMinutes: 0,
      extraMinutes: 15,
      isAddon: true,
      allowStandalone: true,
      isTanningSession: false,
      eligibleForReturnDiscount: false,
      sortOrder: 5,
    },
  ];

  for (const service of services) {
    await prisma.service.upsert({
      where: { slug: service.slug },
      update: {},
      create: service,
    });
  }
}

async function seedConsentTerm() {
  await prisma.consentTerm.upsert({
    where: { version: 1 },
    update: {},
    create: {
      version: 1,
      title: "Termo de consentimento para bronzeamento",
      isCurrent: true,
      body: [
        "Declaro que as informações prestadas na ficha de anamnese são verdadeiras.",
        "Estou ciente dos cuidados e riscos da exposição ao sol e à radiação UV,",
        "e me comprometo a informar qualquer alteração de saúde, uso de medicamentos",
        "ou gestação antes de cada sessão.",
        "Autorizo o tratamento dos meus dados pessoais e de saúde pelo estúdio",
        "Talentos Bronze exclusivamente para a prestação do serviço, conforme a LGPD.",
        "",
        "(Texto provisório — substituir pela versão revisada pela proprietária.)",
      ].join("\n"),
    },
  });
}

async function seedMessageTemplates() {
  const templates = [
    {
      key: "BOOKING_CONFIRMATION" as const,
      body: "Oi, {{nome}}! ☀️ Seu horário na Talentos Bronze está confirmado: {{servico}} em {{data}} às {{hora}}. Código: {{codigo}}. Para remarcar ou cancelar: {{link}}",
    },
    {
      key: "BOOKING_REMINDER" as const,
      body: "Oi, {{nome}}! Passando para lembrar do seu {{servico}} amanhã, {{data}} às {{hora}}. Te esperamos! 💛",
    },
    {
      key: "BOOKING_CANCELLED" as const,
      body: "Oi, {{nome}}. Seu agendamento de {{servico}} em {{data}} foi cancelado. Quando quiser, é só agendar de novo: {{link}}",
    },
    {
      key: "BOOKING_RESCHEDULED" as const,
      body: "Oi, {{nome}}! Seu {{servico}} foi remarcado para {{data}} às {{hora}}. Código: {{codigo}}.",
    },
    {
      key: "RAIN_RESCHEDULE" as const,
      body: "Oi, {{nome}}! 🌧️ A previsão não ajudou e precisamos remarcar seu {{servico}} de {{data}}. A remarcação é gratuita — escolha um novo horário aqui: {{link}}",
    },
    {
      key: "WAITLIST_SLOT_AVAILABLE" as const,
      body: "Oi, {{nome}}! Abriu uma vaga para {{servico}} em {{data}} ({{turno}}). Corre para garantir: {{link}}",
    },
  ];

  for (const template of templates) {
    await prisma.messageTemplate.upsert({
      where: { key_channel: { key: template.key, channel: "WHATSAPP" } },
      update: {},
      create: { ...template, channel: "WHATSAPP" },
    });
  }
}

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@talentosbronze.com.br";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "troque-esta-senha";
  const name = process.env.SEED_ADMIN_NAME ?? "Administradora";

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      name,
      email,
      role: "ADMIN",
      passwordHash: await bcrypt.hash(password, 12),
    },
  });
}

async function main() {
  await seedSettings();
  await seedResources();
  await seedServices();
  await seedConsentTerm();
  await seedMessageTemplates();
  await seedAdmin();

  const counts = {
    servicos: await prisma.service.count(),
    maquinas: await prisma.machine.count(),
    turnosSol: await prisma.sunShift.count(),
    diasExpediente: await prisma.businessHours.count(),
    modelosMensagem: await prisma.messageTemplate.count(),
    usuarios: await prisma.user.count(),
  };
  console.log("✓ Seed concluído:", counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
