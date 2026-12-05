import {
  intelligenceResponse,
  withIntelligenceMember,
} from "@/features/lead-intelligence/server/access";
import { leadPatch } from "@/features/lead-intelligence/lead-patch";
import { patchLead } from "@/features/lead-intelligence/server/crm";
import { readLeadPatchBody } from "@/features/lead-intelligence/server/json-body";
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
      scores: result.scores,
      evidenceIds: result.evidence.map((record) => record.id),
    });
  });
}

export function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withIntelligenceMember(async (client, requestId) => {
    const input = leadPatch.safeParse(await readLeadPatchBody(request));
    if (!input.success) return apiError("INVALID_INPUT", requestId);
    const result = await patchLead(client, (await params).id, input.data, requestId);
    if (!result.ok) return apiError(result.code, requestId);
    return intelligenceResponse(result.lead);
  });
}
