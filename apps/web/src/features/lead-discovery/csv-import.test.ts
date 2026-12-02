import { describe, expect, it } from "vitest";

import { fixtureTime } from "@/test/phase2-fixtures";

import { csvLimits, parseCandidateCsv } from "./csv-import";

const bom = String.fromCharCode(0xfeff);

describe("CSV candidate import", () => {
  it("parses quoted fields, CRLF, BOM and optional columns into csv-source candidates", () => {
    const text =
      bom +
      "external_id,Name,city,phone,website\r\n" +
      'b-1,"Example ""Best"" Books",Example City,+1 415 555 0100,https://books.example.invalid/\r\n' +
      'b-2,"Cafe, Corner",,,\r\n';
    const { candidates, issues } = parseCandidateCsv(text, fixtureTime);
    expect(issues).toEqual([]);
    expect(candidates).toEqual([
      {
        source: "csv",
        externalId: "b-1",
        name: 'Example "Best" Books',
        observedAt: fixtureTime,
        city: "Example City",
        website: "https://books.example.invalid/",
        phone: "+14155550100",
      },
      { source: "csv", externalId: "b-2", name: "Cafe, Corner", observedAt: fixtureTime },
    ]);
  });

  it("rejects unknown and missing columns before reading rows", () => {
    const { candidates, issues } = parseCandidateCsv(
      "name,owner_email\nA,a@example.invalid",
      fixtureTime,
    );
    expect(candidates).toEqual([]);
    expect(issues.map((issue) => issue.message)).toEqual([
      'Unsupported column "owner_email".',
      'Missing required column "external_id".',
    ]);
  });

  it("reports row-level problems with spreadsheet row numbers and keeps valid rows", () => {
    const text = [
      "external_id,name,phone,website",
      "ok-1,Valid,,",
      "bad-phone,Clinic,0141 222 333,",
      "bad-url,Shop,,javascript:alert(1)",
      "short,row",
    ].join("\n");
    const { candidates, issues } = parseCandidateCsv(text, fixtureTime);
    expect(candidates.map((candidate) => candidate.externalId)).toEqual(["ok-1"]);
    expect(issues.map((issue) => [issue.row, issue.column])).toEqual([
      [3, "phone"],
      [4, "website"],
      [5, undefined],
    ]);
  });

  it("enforces size, row and quoting limits", () => {
    const rows = Array.from({ length: csvLimits.maxRows + 1 }, (_, i) => `id-${i},Name ${i}`);
    expect(parseCandidateCsv(["external_id,name", ...rows].join("\n"), fixtureTime).issues).toEqual(
      [{ row: 0, message: `The file has more than ${csvLimits.maxRows} data rows.` }],
    );
    expect(
      parseCandidateCsv('external_id,name\n1,"unterminated', fixtureTime).issues[0]?.message,
    ).toBe("The file ends inside a quoted field.");
    expect(parseCandidateCsv("x".repeat(csvLimits.maxBytes + 1), fixtureTime).candidates).toEqual(
      [],
    );
    expect(parseCandidateCsv("", fixtureTime).issues[0]?.message).toBe("The file is empty.");
  });
});
