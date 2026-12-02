import { json, withMember } from "@/features/lead-discovery/server/http";
import { resumeRun } from "@/features/lead-discovery/server/run-service";
import { apiError } from "@/lib/phase2/api-errors";

type Params = { params: Promise<{ id: string }> };

// Reconciles a queued run (for example after a crash or transient provider failure). Finished
// runs are returned unchanged, so repeated calls are safe.
export function POST(request: Request, { params }: Params) {
  return withMember(request, async ({ client, actorId, requestId }) => {
    const result = await resumeRun(client, (await params).id, actorId);
    return result.ok ? json(result.value, 202) : apiError(result.code, requestId);
  });
}
