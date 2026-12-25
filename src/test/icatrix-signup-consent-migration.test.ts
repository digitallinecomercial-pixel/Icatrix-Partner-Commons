import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "drizzle/migrations/0012_enforce_icatrix_signup_consent_on_insert.sql",
  "utf8",
);
const signupReferredClientMigration = readFileSync(
  "drizzle/migrations/0015_signup_creates_referred_client.sql",
  "utf8",
);

describe("ICATRIX signup consent database guard", () => {
  it("protects opportunity INSERT, UPDATE and DELETE paths", () => {
    expect(migration).toMatch(/BEFORE INSERT OR UPDATE OR DELETE ON public\.opportunities/i);
    expect(migration).toMatch(/IF NEW\.source = 'icatrix_signup' THEN\s+NEW\.do_not_contact := true/i);
    expect(migration).toMatch(/OLD\.source = 'icatrix_signup'[\s\S]*?NEW\.source IS DISTINCT FROM OLD\.source/i);
  });

  it("blocks contact activities unless the related opportunity permits contact", () => {
    expect(migration).toMatch(/BEFORE INSERT OR UPDATE ON public\.activities/i);
    expect(migration).toMatch(/v_do_not_contact IS TRUE AND NEW\.type <> 'observacao'/i);
    expect(migration).toMatch(/IF NOT FOUND THEN\s+RAISE EXCEPTION/i);
  });

  it("does not grant execution of the trigger function to client roles", () => {
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.guard_icatrix_signup_contact_restrictions\(\) FROM PUBLIC, anon, authenticated/i);
  });

  it("registers referred_clients on ICATRIX signup with first-touch attribution and service_role-only execute", () => {
    expect(signupReferredClientMigration).toMatch(/INSERT INTO public\.referred_clients/i);
    expect(signupReferredClientMigration).toMatch(/'icatrix_signup'/i);
    expect(signupReferredClientMigration).toMatch(/ON CONFLICT \(\(lower\(email\)\)\) WHERE email IS NOT NULL DO NOTHING/i);
    expect(signupReferredClientMigration).toMatch(/REVOKE EXECUTE ON FUNCTION public\.process_icatrix_signup_event\(text,jsonb\) FROM PUBLIC, anon, authenticated/i);
  });
});
