import {
  analysisInput,
  idempotencyKey,
  pageQuery,
} from "../../../../../../../../packages/shared/phase2/schemas";
import { readAnalyses, submitAnalysis } from "@/features/lead-intelligence/server/analyses";
import {
  intelligenceResponse,
  withIntelligenceMember,
} from "@/features/lead-intelligence/server/access";
import { readLeadPatchBody } from "@/features/lead-intelligence/server/json-body";
import { apiError } from "@/lib/phase2/api-errors";

type Context = { params: Promise<{ id: string }> };

export function GET(request: Request, { params }: Context) {
  return withIntelligenceMember(async (client, requestId) => {
    const query = new URL(request.url).searchParams;
    if (
      [...query.keys()].some(
        (key) => !["limit", "cursor"].includes(key) || query.getAll(key).length !== 1,
      )
    ) {
      return apiError("INVALID_INPUT", requestId);
    }
    const parsed = pageQuery.safeParse({
      ...(query.has("limit") && { limit: Number(query.get("limit")) }),
      ...(query.has("cursor") && { cursor: query.get("cursor") }),
    });
    if (!parsed.success) return apiError("INVALID_INPUT", requestId);
    const { id } = await params;
    const results = await readAnalyses(client, id, parsed.data.limit, parsed.data.cursor);
    return results.ok
      ? intelligenceResponse({ items: results.items, nextCursor: results.nextCursor })
      : apiError(results.code, requestId);
  });
}

export function POST(request: Request, { params }: Context) {
  return withIntelligenceMember(async (client, requestId) => {
    const key = idempotencyKey.safeParse(request.headers.get("Idempotency-Key"));
    if (!key.success) return apiError("INVALID_INPUT", requestId);
    const input = analysisInput.safeParse(await readLeadPatchBody(request));
    if (!input.success) return apiError("INVALID_INPUT", requestId);
    const { id } = await params;
    const result = await submitAnalysis(
      client,
      id,
      input.data.expectedUpdatedAt,
      key.data,
      requestId,
    );
    return result.ok
      ? Response.json(
          { data: result.job },
          { status: 202, headers: { "Cache-Control": "private, no-store" } },
        )
      : apiError(result.code, requestId);
  });
}
