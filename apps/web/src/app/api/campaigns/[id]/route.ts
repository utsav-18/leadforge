import { updateCampaignInput } from "@/features/lead-discovery/campaign";
import { getCampaign, updateCampaign } from "@/features/lead-discovery/server/campaign-service";
import { json, readJsonBody, withMember } from "@/features/lead-discovery/server/http";
import { apiError } from "@/lib/phase2/api-errors";

type Params = { params: Promise<{ id: string }> };

export function GET(request: Request, { params }: Params) {
  return withMember(request, async ({ client, requestId }) => {
    const result = await getCampaign(client, (await params).id);
    return result.ok ? json(result.value) : apiError(result.code, requestId);
  });
}

export function PATCH(request: Request, { params }: Params) {
  return withMember(request, async ({ client, requestId }) => {
    const body = await readJsonBody(request);
    if (!body.ok) return apiError(body.code, requestId);
    const input = updateCampaignInput.safeParse(body.body);
    if (!input.success) return apiError("INVALID_INPUT", requestId);
    const result = await updateCampaign(client, (await params).id, input.data);
    return result.ok ? json(result.value) : apiError(result.code, requestId);
  });
}
