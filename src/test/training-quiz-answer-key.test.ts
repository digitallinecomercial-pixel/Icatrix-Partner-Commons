import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const hardening = readFileSync("drizzle/migrations/0004_harden_superadmin_and_training_quiz.sql", "utf8");
const adminReader = readFileSync("drizzle/migrations/0014_admin_training_quiz_reader.sql", "utf8");
const screen = readFileSync("src/routes/_authenticated/universidade.tsx", "utf8");

describe("gabarito das provas", () => {
  it("não concede a coluna do gabarito aos parceiros", () => {
    const grant = hardening.match(/GRANT SELECT \(([\s\S]*?)\) ON public\.trainings TO authenticated/i);
    expect(grant).not.toBeNull();
    expect(grant![1]).not.toMatch(/quiz_questions/);
    expect(hardening).toMatch(/REVOKE SELECT ON public\.trainings FROM authenticated/i);
  });

  it("entrega o gabarito somente a administradores", () => {
    expect(adminReader).toMatch(/NOT public\.is_admin\(\) THEN\s+RAISE EXCEPTION 'Acesso restrito'/i);
    expect(adminReader).toMatch(/REVOKE EXECUTE ON FUNCTION public\.get_training_quiz_admin\(uuid\) FROM public, anon/i);
  });

  it("a lista de treinamentos não pede o gabarito ao banco", () => {
    const select = screen.match(/\.from\("trainings"\)\s*\.select\("([^"]+)"\)/);
    expect(select).not.toBeNull();
    expect(select![1]).not.toMatch(/quiz_questions/);
  });
});
