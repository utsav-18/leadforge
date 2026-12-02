import { createCampaignInput, listCampaignsQuery } from "@/features/lead-discovery/campaign";
import { createCampaign, listCampaigns } from "@/features/lead-discovery/server/campaign-service";
import {
  idempotencyKeyFrom,
  json,
  readJsonBody,
  withMember,
} from "@/features/lead-discovery/server/http";
import { apiError } from "@/lib/phase2/api-errors";

export function GET(request: Request) {
  return withMember(request, async ({ client, requestId }) => {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const query = listCampaignsQuery.safeParse(params);
    if (!query.success) return apiError("INVALID_INPUT", requestId);
    const result = await listCampaigns(client, query.data);
    return result.ok ? json(result.value) : apiError(result.code, requestId);
  });
}

export function POST(request: Request) {
  return withMember(request, async ({ client, actorId, requestId }) => {
    const key = idempotencyKeyFrom(request);
    if (key === null) return apiError("INVALID_INPUT", requestId);
    const body = await readJsonBody(request);
    if (!body.ok) return apiError(body.code, requestId);
    const input = createCampaignInput.safeParse(body.body);
    if (!input.success) return apiError("INVALID_INPUT", requestId);
    const result = await createCampaign(client, input.data, { actorId, idempotencyKey: key });
    if (!result.ok) return apiError(result.code, requestId);
    const { replayed, ...campaign } = result.value;
    return json(campaign, replayed ? 200 : 201);
  });
}
