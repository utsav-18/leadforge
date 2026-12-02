import { getCampaign } from "@/features/lead-discovery/server/campaign-service";
import { json, withMember } from "@/features/lead-discovery/server/http";
import { suggestKeywords } from "@/features/lead-discovery/server/keywords";
import { apiError } from "@/lib/phase2/api-errors";

type Params = { params: Promise<{ id: string }> };

// Context comes from the stored campaign; suggestions are editable and never start a run.
export function POST(request: Request, { params }: Params) {
  return withMember(request, async ({ client, requestId }) => {
    const campaign = await getCampaign(client, (await params).id);
    if (!campaign.ok) return apiError(campaign.code, requestId);
    return json(await suggestKeywords(campaign.value, requestId));
  });
}
