import { describe, expect, it } from "vitest";
import {
  SELF_HELP_CHECKLIST,
  isSelfHelpChecklistComplete,
} from "@/lib/cek-mandiri";

describe("Checklist atasi sendiri sebelum kirim tiket", () => {
  it("punya minimal dua butir dengan id unik", () => {
    expect(SELF_HELP_CHECKLIST.length).toBeGreaterThanOrEqual(2);
    const ids = SELF_HELP_CHECKLIST.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("belum lengkap kalau belum ada yang dicentang", () => {
    expect(isSelfHelpChecklistComplete({})).toBe(false);
  });

  it("belum lengkap kalau baru sebagian dicentang", () => {
    const [first] = SELF_HELP_CHECKLIST;
    expect(isSelfHelpChecklistComplete({ [first.id]: true })).toBe(false);
  });

  it("belum lengkap kalau ada butir yang dicentang lalu dilepas", () => {
    const checked = Object.fromEntries(
      SELF_HELP_CHECKLIST.map((item) => [item.id, true]),
    );
    checked[SELF_HELP_CHECKLIST[1].id] = false;
    expect(isSelfHelpChecklistComplete(checked)).toBe(false);
  });

  it("lengkap hanya kalau semua butir dicentang", () => {
    const checked = Object.fromEntries(
      SELF_HELP_CHECKLIST.map((item) => [item.id, true]),
    );
    expect(isSelfHelpChecklistComplete(checked)).toBe(true);
  });
});
