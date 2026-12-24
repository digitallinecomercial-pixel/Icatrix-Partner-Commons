import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("drizzle/migrations/0013_save_signup_segments.sql", "utf8");

describe("partner signup segments migration", () => {
  it("preserves the existing profile fields and default partner role", () => {
    expect(migration).toMatch(/INSERT INTO public\.profiles\s*\([\s\S]*?experience, work_mode, segments/i);
    expect(migration).toMatch(/coalesce\(new\.raw_user_meta_data->>'full_name', ''\)/i);
    expect(migration).toMatch(/coalesce\(new\.raw_user_meta_data->>'country', 'Brasil'\)/i);
    expect(migration).toMatch(/INSERT INTO public\.user_roles \(user_id, role\)[\s\S]*?'parceiro_comercial'/i);
    expect(migration).toMatch(/RETURN new;/i);
  });

  it("accepts only JSON arrays and bounds each segment before storing text[]", () => {
    expect(migration).toMatch(/jsonb_typeof\(new\.raw_user_meta_data->'segments'\) = 'array'/i);
    expect(migration).toMatch(/jsonb_array_elements_text\(new\.raw_user_meta_data->'segments'\)/i);
    expect(migration).toMatch(/left\(trim\(segment\.value\), 80\)/i);
    expect(migration).toMatch(/LIMIT 20/i);
    expect(migration).toMatch(/ARRAY\[\]::text\[\]/i);
  });

  it("does not modify or replace the historical migrations", () => {
    expect(migration).not.toMatch(/DROP TRIGGER|DROP TABLE|ALTER TABLE/i);
  });
});
