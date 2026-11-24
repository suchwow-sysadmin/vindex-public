// Policy checks on the real records directory.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { validateDir } from "../src/validate";

const RECORDS = join(import.meta.dir, "..", "records");

describe("seed records", () => {
  test("validate with no errors", async () => {
    const { errors } = await validateDir(RECORDS);
    expect(errors).toEqual([]);
  });
  test("no seed is verified", async () => {
    const { records } = await validateDir(RECORDS);
    const verified = records.filter((r) => r.data?.verification?.status === "verified").map((r) => r.id);
    expect(verified).toEqual([]);
  });
  test("every Violation names at least one actor", async () => {
    const { records } = await validateDir(RECORDS);
    const bare = records.filter((r) => r.kind === "Violation" && !(r.data.actors?.length > 0)).map((r) => r.id);
    expect(bare).toEqual([]);
  });
});
