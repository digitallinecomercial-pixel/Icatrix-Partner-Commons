import { defineConfig } from "drizzle-kit";

const migrationUrl =
  process.env["LOVABLE_DB_MIGRATION_URL"] ??
  process.env["SUPABASE_DB_URL"] ??
  "";

if (!migrationUrl) {
  throw new Error(
    "Configure LOVABLE_DB_MIGRATION_URL or SUPABASE_DB_URL in GitHub Actions secrets.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./drizzle/schema.ts",
  out: "./drizzle/migrations",
  dbCredentials: {
    url: migrationUrl,
  },
});
