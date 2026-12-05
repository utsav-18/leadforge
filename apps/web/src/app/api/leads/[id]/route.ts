import {
  intelligenceResponse,
  withIntelligenceMember,
} from "@/features/lead-intelligence/server/access";
import { getLead } from "@/features/lead-intelligence/server/reads";
import { apiError } from "@/lib/phase2/api-errors";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withIntelligenceMember(async (client, requestId) => {
    const result = await getLead(client, (await params).id);
    if (!result.ok) return apiError(result.code, requestId);
    const { id, name, category, city } = result.business;
    return intelligenceResponse({
      lead: result.summary,
      business: { id, name, category, city },
      scores: [],
      evidenceIds: result.evidence.map((record) => record.id),
    });
  });
}
