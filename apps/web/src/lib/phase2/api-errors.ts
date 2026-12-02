import {
  errorStatuses,
  type ApiResult,
  type ErrorCode,
} from "../../../../../packages/shared/phase2/contracts";
import { id } from "../../../../../packages/shared/phase2/schemas";

const messages: Record<ErrorCode, string> = {
  INVALID_INPUT: "The request contains invalid input.",
  UNAUTHENTICATED: "Sign in to continue.",
  INACTIVE_MEMBER: "Active membership is required.",
  FORBIDDEN: "This operation is unavailable to your account.",
  NOT_FOUND: "The requested resource could not be found.",
  INVALID_TRANSITION: "This state transition is unavailable.",
  STALE_VERSION: "The resource changed. Reload and try again.",
  SUPPRESSED: "This recipient is suppressed.",
  IDEMPOTENCY_CONFLICT: "This key has already been used for a different request.",
  RATE_LIMITED: "Too many requests. Try again later.",
  PROVIDER_ERROR: "The request could not be completed.",
  PROVIDER_UNAVAILABLE: "The service is temporarily unavailable.",
};

export function apiError(code: ErrorCode, requestId: string): Response {
  const body: ApiResult<never> = {
    error: {
      code,
      message: messages[code],
      requestId: id.safeParse(requestId).success ? requestId : crypto.randomUUID(),
    },
  };
  return Response.json(body, {
    status: errorStatuses[code],
    headers: { "Cache-Control": "private, no-store" },
  });
}

const databaseCodes: Record<string, ErrorCode> = {
  "22023": "INVALID_INPUT",
  "42501": "FORBIDDEN",
  "23505": "IDEMPOTENCY_CONFLICT",
  "40001": "STALE_VERSION",
  P0001: "INVALID_TRANSITION",
  P0002: "NOT_FOUND",
};

export function databaseErrorCode(sqlState: string): ErrorCode {
  return (
    (Object.hasOwn(databaseCodes, sqlState) && databaseCodes[sqlState]) || "PROVIDER_UNAVAILABLE"
  );
}
