import { leadListQuery } from "@/features/lead-intelligence/query";
import {
  intelligenceResponse,
  withIntelligenceMember,
} from "@/features/lead-intelligence/server/access";
import { listLeads } from "@/features/lead-intelligence/server/reads";
import { apiError } from "@/lib/phase2/api-errors";

export function GET(request: Request) {
  return withIntelligenceMember(async (client, requestId) => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].length !== new Set(params.keys()).size)
      return apiError("INVALID_INPUT", requestId);
    const query = leadListQuery.safeParse(Object.fromEntries(params));
    if (!query.success) return apiError("INVALID_INPUT", requestId);
    const result = await listLeads(client, query.data);
    if (!result.ok) return apiError(result.code, requestId);
    return intelligenceResponse({
      items: result.items.map(({ summary }) => summary),
      nextCursor: result.nextCursor,
    });
  });
}
