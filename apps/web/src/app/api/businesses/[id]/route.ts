import {
  intelligenceResponse,
  withIntelligenceMember,
} from "@/features/lead-intelligence/server/access";
import { getBusiness } from "@/features/lead-intelligence/server/reads";
import { apiError } from "@/lib/phase2/api-errors";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withIntelligenceMember(async (client, requestId) => {
    const result = await getBusiness(client, (await params).id);
    if (!result.ok) return apiError(result.code, requestId);
    const { website_url: websiteUrl, ...business } = result.business;
    return intelligenceResponse({
      business: { ...business, websiteUrl },
      sources: result.sources,
      leads: result.leads,
      hasMoreLeads: result.hasMoreLeads,
    });
  });
}
