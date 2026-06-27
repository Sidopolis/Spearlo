import { defineConfig } from "drizzle-kit";

// Run `npm run db:push` after setting DATABASE_URL to create the table in Neon.
export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  verbose: true,
  strict: true,
});
