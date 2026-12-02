import { z } from "zod";

import { id, timestamp } from "../../../../../../packages/shared/phase2/schemas";

/**
 * Opaque keyset cursor. `scope` binds it to the filter it was issued for (a status, campaign or
 * run), so a cursor cannot be replayed against an incompatible query.
 */
const cursorPayload = z.strictObject({
  c: timestamp.nullable(),
  i: id,
  s: z.string().max(64).nullable(),
});

export type KeysetCursor = { createdAt: string | null; id: string };

export function encodeCursor(last: KeysetCursor, scope: string | null): string {
  const payload = JSON.stringify({ c: last.createdAt, i: last.id, s: scope });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string, scope: string | null): KeysetCursor | null {
  try {
    const parsed = cursorPayload.safeParse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
    );
    if (!parsed.success || parsed.data.s !== scope) return null;
    return { createdAt: parsed.data.c, id: parsed.data.i };
  } catch {
    return null;
  }
}

/** PostgREST filter for rows after the cursor in `created_at DESC, id DESC` order. */
export function descendingAfter(cursor: KeysetCursor): string | null {
  if (!cursor.createdAt) return null;
  // Both values are schema-validated (ISO timestamp and UUID) before entering the filter.
  return `created_at.lt."${cursor.createdAt}",and(created_at.eq."${cursor.createdAt}",id.lt.${cursor.id})`;
}
