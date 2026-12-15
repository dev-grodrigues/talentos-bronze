import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
    // Opcional: necessário apenas para `prisma migrate dev` em alguns provedores
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
