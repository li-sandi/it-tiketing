import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { escapeIlikePattern, sanitizeSearchTerm } from "@/lib/ilike";

// Meniru ILIKE Postgres dengan escape default `\`, untuk memastikan pola hasil
// escape hanya cocok dengan nilai yang persis sama.
function ilikeMatches(pattern: string, value: string) {
  let regex = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "\\" && i + 1 < pattern.length) {
      i += 1;
      regex += pattern[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    } else if (char === "%") {
      regex += ".*";
    } else if (char === "_") {
      regex += ".";
    } else {
      regex += char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${regex}$`, "is").test(value);
}

const ASSETS = ["LAP-001", "LAP_001", "LAPX001", "PC%01", "PC-01", "SRV\\01", "srv01"];

describe("escapeIlikePattern", () => {
  it.each([
    ["%", []],
    ["_", []],
    ["%%", []],
    ["LAP_001", ["LAP_001"]],
    ["lap-001", ["LAP-001"]],
    ["PC%01", ["PC%01"]],
    ["SRV\\01", ["SRV\\01"]],
    ["SRV\\%", []],
  ])("input %j only matches %j", (input, expected) => {
    const pattern = escapeIlikePattern(input);
    expect(ASSETS.filter((asset) => ilikeMatches(pattern, asset))).toEqual(expected);
  });
});

describe("sanitizeSearchTerm", () => {
  it("drops wildcard and PostgREST filter syntax", () => {
    expect(sanitizeSearchTerm("a%b_c*d")).toBe("abcd");
    expect(sanitizeSearchTerm('x,status.eq.baru),("y')).toBe("xstatus.eq.baruy");
    expect(sanitizeSearchTerm("a\\b")).toBe("ab");
  });

  it("trims and caps length", () => {
    expect(sanitizeSearchTerm(`  ${"x".repeat(100)}  `)).toHaveLength(80);
  });
});

// Penjaga regresi: setiap `.ilike(` di route harus memakai pola yang sudah
// di-escape, supaya lokasi baru tidak lupa.
describe("ilike call sites", () => {
  function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sourceFiles(path);
      return /\.(ts|tsx)$/.test(name) && !path.includes("__tests__") ? [path] : [];
    });
  }

  const files = [...sourceFiles("app"), ...sourceFiles("lib"), ...sourceFiles("components")];

  it("escape every .ilike() value", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (!line.includes(".ilike(")) return;
        const context = lines.slice(Math.max(0, index - 3), index + 1).join("\n");
        if (!/escapeIlikePattern\(|escapedAssetNo/.test(context)) {
          offenders.push(`${file}:${index + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it("sanitize every ilike inside .or() filters", () => {
    const offenders = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      return /\.or\([^)]*\.ilike\./.test(source) && !source.includes("sanitizeSearchTerm(");
    });
    expect(offenders).toEqual([]);
  });
});
