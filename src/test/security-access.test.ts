// Exercise the exact migration predicates in a SQL engine. Live PostgreSQL
// policy installation is checked separately with pg_policies and the scanner.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("drizzle/migrations/0002_restrict_settings_and_material_downloads.sql", "utf8");

function predicate(policy: string) {
  const statement = migration.split(";").find((sql) => sql.includes(`ALTER POLICY ${policy} `));
  const expression = statement?.match(/USING\s*\(([\s\S]*)\)\s*$/)?.[1];
  if (!expression) throw new Error(`Missing policy: ${policy}`);
  return expression;
}

function evaluate(admin: boolean, approved: boolean, query: string): string[] {
  const sql = `
    CREATE SCHEMA public;
    CREATE SCHEMA storage;
    CREATE TABLE actor (admin BOOLEAN, approved BOOLEAN);
    INSERT INTO actor VALUES (${admin}, ${approved});
    CREATE MACRO public.is_admin() AS (SELECT admin FROM actor);
    CREATE MACRO public.is_active_partner() AS (SELECT approved FROM actor);
    CREATE TABLE public.program_settings (key VARCHAR);
    INSERT INTO public.program_settings VALUES ('program'), ('finance'), ('internal');
    CREATE TABLE public.materials (file_url VARCHAR, published BOOLEAN);
    INSERT INTO public.materials VALUES ('published.pdf', true), ('draft.pdf', false), ('partner-materials/nested.pdf', true);
    CREATE TABLE storage.objects (name VARCHAR, bucket_id VARCHAR);
    INSERT INTO storage.objects VALUES
      ('published.pdf', 'partner-materials'), ('draft.pdf', 'partner-materials'),
      ('unlisted.pdf', 'partner-materials'), ('nested.pdf', 'partner-materials'),
      ('published.pdf', 'payment-receipts');
    ${query}
  `;
  const rows = JSON.parse(execFileSync("duckdb", ["-json", "-c", sql], { encoding: "utf8" })) as { value: string }[];
  return rows.map((row) => row.value);
}

describe("Selected security policy regressions", () => {
  it("limits settings to administrators or approved partners' program rules", () => {
    const query = `SELECT key AS value FROM public.program_settings WHERE ${predicate("settings_select")} ORDER BY key`;
    expect(evaluate(true, false, query)).toEqual(["finance", "internal", "program"]);
    expect(evaluate(false, true, query)).toEqual(["finance", "program"]);
    // Pending, rejected and suspended accounts all fail is_active_partner().
    expect(evaluate(false, false, query)).toEqual([]);
  });

  it("limits partner downloads to published library files and the correct bucket", () => {
    const query = `SELECT name AS value FROM storage.objects WHERE ${predicate("materials_storage_read")} ORDER BY name`;
    expect(evaluate(true, false, query)).toEqual(["draft.pdf", "nested.pdf", "published.pdf", "unlisted.pdf"]);
    expect(evaluate(false, true, query)).toEqual(["nested.pdf", "published.pdf"]);
    expect(evaluate(false, false, query)).toEqual([]);
  });
});