import { parseCandidateCsv } from "@/features/lead-discovery/csv-import";
import { importRunInput } from "@/features/lead-discovery/run";
import {
  idempotencyKeyFrom,
  json,
  readJsonBody,
  withMember,
} from "@/features/lead-discovery/server/http";
import { startRun } from "@/features/lead-discovery/server/run-service";
import { apiError } from "@/lib/phase2/api-errors";

type Params = { params: Promise<{ id: string }> };

// Imports a reviewed CSV into a CSV-source campaign. The server re-parses the file; any row
// problem rejects the whole import so the reviewed preview always matches what is admitted.
export function POST(request: Request, { params }: Params) {
  return withMember(request, async ({ client, actorId, requestId }) => {
    const key = idempotencyKeyFrom(request);
    if (key === null) return apiError("INVALID_INPUT", requestId);
    const body = await readJsonBody(request);
    if (!body.ok) return apiError(body.code, requestId);
    const input = importRunInput.safeParse(body.body);
    if (!input.success) return apiError("INVALID_INPUT", requestId);

    const parsed = parseCandidateCsv(input.data.csv, new Date().toISOString());
    if (parsed.issues.length > 0 || parsed.candidates.length === 0) {
      return apiError("INVALID_INPUT", requestId);
    }
    const result = await startRun(
      client,
      (await params).id,
      {
        keywords: [],
        expectedUpdatedAt: input.data.expectedUpdatedAt,
        candidates: parsed.candidates,
      },
      { actorId, idempotencyKey: key ?? crypto.randomUUID(), requestId },
    );
    return result.ok ? json(result.value, 202) : apiError(result.code, requestId);
  });
}
