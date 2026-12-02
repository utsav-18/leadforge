import { pageInput } from "@/features/lead-discovery/run";
import { json, withMember } from "@/features/lead-discovery/server/http";
import { getRun, listCandidates } from "@/features/lead-discovery/server/run-service";
import { apiError } from "@/lib/phase2/api-errors";

type Params = { params: Promise<{ id: string }> };

// Run state, counts and a page of candidate decisions.
export function GET(request: Request, { params }: Params) {
  return withMember(request, async ({ client, requestId }) => {
    const page = pageInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!page.success) return apiError("INVALID_INPUT", requestId);
    const runId = (await params).id;
    const run = await getRun(client, runId);
    if (!run.ok) return apiError(run.code, requestId);
    const candidates = await listCandidates(client, runId, page.data);
    if (!candidates.ok) return apiError(candidates.code, requestId);
    return json({ run: run.value, candidates: candidates.value });
  });
}
