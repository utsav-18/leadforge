import { discoveryCandidate } from "../../../../../packages/shared/phase2/schemas";

import type { ImportedCandidate } from "./identity";

export const csvLimits = { maxBytes: 256 * 1024, maxRows: 200, maxFieldLength: 2048 } as const;

const requiredColumns = ["external_id", "name"] as const;
const optionalColumns = ["city", "category", "industry_key", "website", "phone"] as const;
const knownColumns = new Set<string>([...requiredColumns, ...optionalColumns]);

export type CsvIssue = { row: number; column?: string; message: string };
export type CsvImportResult = { candidates: ImportedCandidate[]; issues: CsvIssue[] };

/** RFC 4180 tokenizer: quoted fields, doubled quotes and CRLF/LF line endings. */
function tokenize(text: string): { rows: string[][]; error: string | null } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;

    if (field.length > csvLimits.maxFieldLength) {
      return { rows, error: `Row ${rows.length + 1} has a field over the length limit.` };
    }
  }
  if (quoted) return { rows, error: "The file ends inside a quoted field." };
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return { rows: rows.filter((cells) => cells.some((cell) => cell.trim() !== "")), error: null };
}

function normalizePhone(value: string): string | null {
  const compact = value.replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{1,14}$/.test(compact) ? compact : null;
}

/**
 * Parses a reviewed CSV into candidates for the `csv` source. Unknown columns are rejected so that
 * unreviewed personal data cannot enter discovery by accident.
 */
export function parseCandidateCsv(text: string, observedAt: string): CsvImportResult {
  if (new TextEncoder().encode(text).byteLength > csvLimits.maxBytes) {
    return { candidates: [], issues: [{ row: 0, message: "The file is larger than 256 KB." }] };
  }
  const { rows, error } = tokenize(text.replace(/^﻿/, ""));
  if (error) return { candidates: [], issues: [{ row: 0, message: error }] };

  const [header, ...data] = rows;
  if (!header) return { candidates: [], issues: [{ row: 0, message: "The file is empty." }] };
  const columns = header.map((column) => column.trim().toLowerCase());

  const issues: CsvIssue[] = [];
  for (const column of columns) {
    if (!knownColumns.has(column))
      issues.push({ row: 1, column, message: `Unsupported column "${column}".` });
  }
  for (const column of requiredColumns) {
    if (!columns.includes(column))
      issues.push({ row: 1, column, message: `Missing required column "${column}".` });
  }
  if (new Set(columns).size !== columns.length)
    issues.push({ row: 1, message: "Column names must be unique." });
  if (data.length === 0) issues.push({ row: 0, message: "The file has no data rows." });
  if (data.length > csvLimits.maxRows)
    issues.push({ row: 0, message: `The file has more than ${csvLimits.maxRows} data rows.` });
  if (issues.length) return { candidates: [], issues };

  const candidates: ImportedCandidate[] = [];
  data.forEach((cells, index) => {
    const row = index + 2;
    if (cells.length !== columns.length) {
      issues.push({ row, message: `Expected ${columns.length} fields, found ${cells.length}.` });
      return;
    }
    const value = (column: string) => {
      const cell = cells[columns.indexOf(column)]?.trim();
      return cell ? cell : undefined;
    };

    const phoneText = value("phone");
    const phone = phoneText === undefined ? undefined : normalizePhone(phoneText);
    if (phone === null) {
      issues.push({ row, column: "phone", message: "Phone must use E.164, such as +14155550100." });
      return;
    }

    const parsed = discoveryCandidate.safeParse({
      source: "csv",
      externalId: value("external_id"),
      name: value("name"),
      observedAt,
      city: value("city"),
      category: value("category"),
      industryKey: value("industry_key")?.toLowerCase(),
      website: value("website"),
    });
    if (!parsed.success) {
      for (const problem of parsed.error.issues) {
        issues.push({ row, column: String(problem.path[0] ?? ""), message: problem.message });
      }
      return;
    }
    candidates.push(phone ? { ...parsed.data, phone } : parsed.data);
  });

  return { candidates, issues };
}
