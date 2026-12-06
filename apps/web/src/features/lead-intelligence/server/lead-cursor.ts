import { createHash } from "node:crypto";
import { z } from "zod";
import { id, score, timestamp } from "../../../../../../packages/shared/phase2/schemas";
import type { LeadListQuery } from "../query";

const cursorSchema = z.strictObject({
  id,
  createdAt: timestamp,
  score: score.nullable(),
  scope: z.string(),
});

type Position = Omit<z.infer<typeof cursorSchema>, "scope">;

function scope(query: LeadListQuery): string {
  return createHash("sha256")
    .update(JSON.stringify([query.stage, query.assignedTo, query.q, query.sort ?? "newest"]))
    .digest("base64url");
}

export function encodeLeadCursor(last: Position, query: LeadListQuery): string {
  return Buffer.from(JSON.stringify({ ...last, scope: scope(query) })).toString("base64url");
}

export function leadCursorFilter(value: string, query: LeadListQuery): string | null {
  try {
    const parsed = cursorSchema.safeParse(JSON.parse(Buffer.from(value, "base64url").toString()));
    if (!parsed.success || parsed.data.scope !== scope(query)) return null;
    const { id, createdAt, score } = parsed.data;
    const comparator = query.sort === "oldest" ? "gt" : "lt";
    const older = `created_at.${comparator}."${createdAt}",and(created_at.eq."${createdAt}",id.${comparator}.${id})`;
    if (query.sort !== "score") return older;
    if (score === null) return `and(score.is.null,or(${older}))`;
    return `score.lt.${score},score.is.null,and(score.eq.${score},or(${older}))`;
  } catch {
    return null;
  }
}
