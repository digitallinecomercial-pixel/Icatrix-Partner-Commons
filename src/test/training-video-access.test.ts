import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("drizzle/migrations/0018_training_video_private_access.sql", "utf8");
const predicate = migration.match(/USING \(([\s\S]*)\);/)?.[1];
if (!predicate) throw new Error("Missing training video access predicate");

function visibleVideos(approved: boolean) {
  const sql = `
    CREATE SCHEMA public; CREATE SCHEMA storage;
    CREATE MACRO public.is_active_partner() AS ${approved};
    CREATE TABLE public.trainings (published BOOLEAN, video_url VARCHAR);
    INSERT INTO public.trainings VALUES
      (true, 'storage://partner-materials/trainings/demo.mp4'),
      (false, 'storage://partner-materials/trainings/draft.mp4');
    CREATE TABLE storage.objects (bucket_id VARCHAR, name VARCHAR);
    INSERT INTO storage.objects VALUES
      ('partner-materials','trainings/demo.mp4'),
      ('partner-materials','trainings/draft.mp4'),
      ('partner-materials','trainings/unlisted.mp4'),
      ('payment-receipts','trainings/demo.mp4');
    SELECT name FROM storage.objects WHERE ${predicate} ORDER BY name;
  `;
  return JSON.parse(execFileSync("duckdb", ["-json", "-c", sql], { encoding: "utf8" })) as { name: string }[];
}

describe("private University videos", () => {
  it("allows approved partners only videos attached to published training in the materials bucket", () => {
    expect(visibleVideos(true)).toEqual([{ name: "trainings/demo.mp4" }]);
  });
  it("does not allow pending, rejected or suspended partners", () => {
    expect(visibleVideos(false)).toEqual([]);
  });
});