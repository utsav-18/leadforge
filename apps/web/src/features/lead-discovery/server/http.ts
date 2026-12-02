import { id, idempotencyKey } from "../../../../../../packages/shared/phase2/schemas";
import type { ErrorCode } from "../../../../../../packages/shared/phase2/contracts";
import { getActiveMemberContext } from "@/features/auth/server/membership";
import { apiError } from "@/lib/phase2/api-errors";

import type { MemberClient } from "./campaign-service";

const maxBodyBytes = 64 * 1024;

export type RouteContext = { client: MemberClient; actorId: string; requestId: string };

export function requestIdFrom(request: Request): string {
  const supplied = request.headers.get("x-request-id");
  return supplied && id.safeParse(supplied).success ? supplied : crypto.randomUUID();
}

/**
 * Reads an optional `Idempotency-Key`. Returns null when the supplied key is malformed and
 * undefined when absent.
 */
export function idempotencyKeyFrom(request: Request): string | null | undefined {
  const key = request.headers.get("idempotency-key");
  if (key === null) return undefined;
  return idempotencyKey.safeParse(key).success ? key : null;
}

export function json<T>(data: T, status = 200): Response {
  return Response.json({ data }, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** Resolves the verified active member before any feature read or mutation. */
export async function withMember(
  request: Request,
  handler: (context: RouteContext) => Promise<Response>,
): Promise<Response> {
  const requestId = requestIdFrom(request);
  const member = await getActiveMemberContext();
  if (!member.ok) return apiError(member.code, requestId);
  try {
    return await handler({ client: member.client, actorId: member.actorId, requestId });
  } catch {
    // Raw failures stay out of responses; telemetry is added with the monitoring decision.
    return apiError("PROVIDER_UNAVAILABLE", requestId);
  }
}

export async function readJsonBody(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; code: ErrorCode }> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > maxBodyBytes) return { ok: false, code: "INVALID_INPUT" };
  try {
    const text = await request.text();
    if (text.length > maxBodyBytes) return { ok: false, code: "INVALID_INPUT" };
    return { ok: true, body: text ? JSON.parse(text) : {} };
  } catch {
    return { ok: false, code: "INVALID_INPUT" };
  }
}
