import { pageInput, startRunInput } from "@/features/lead-discovery/run";
import {
  idempotencyKeyFrom,
  json,
  readJsonBody,
  withMember,
} from "@/features/lead-discovery/server/http";
import { listRuns, startRun } from "@/features/lead-discovery/server/run-service";
import { apiError } from "@/lib/phase2/api-errors";

type Params = { params: Promise<{ id: string }> };

export function GET(request: Request, { params }: Params) {
  return withMember(request, async ({ client, requestId }) => {
    const page = pageInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!page.success) return apiError("INVALID_INPUT", requestId);
    const result = await listRuns(client, (await params).id, page.data);
    return result.ok ? json(result.value) : apiError(result.code, requestId);
  });
}

// Starts a keyword run for a provider-backed campaign. Returns 202 with the run and its job ID.
export function POST(request: Request, { params }: Params) {
  return withMember(request, async ({ client, actorId, requestId }) => {
    const key = idempotencyKeyFrom(request);
    if (key === null) return apiError("INVALID_INPUT", requestId);
    const body = await readJsonBody(request);
    if (!body.ok) return apiError(body.code, requestId);
    const input = startRunInput.safeParse(body.body);
    if (!input.success) return apiError("INVALID_INPUT", requestId);
    const result = await startRun(client, (await params).id, input.data, {
      actorId,
      idempotencyKey: key ?? crypto.randomUUID(),
      requestId,
    });
    return result.ok ? json(result.value, 202) : apiError(result.code, requestId);
  });
}
