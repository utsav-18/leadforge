import {
  jobRef,
  enqueueInput,
  type EnqueueInput,
} from "../../../../../packages/shared/phase2/jobs";
import { id } from "../../../../../packages/shared/phase2/schemas";
import type { createServerSupabaseClient } from "@/lib/supabase/server";

import { databaseErrorCode } from "./api-errors";

type MemberClient = NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;

function parseJob(row: { id: string; kind: string; status: string; resource_id: string }) {
  const parsed = jobRef.safeParse({
    id: row.id,
    kind: row.kind,
    status: row.status,
    resourceId: row.resource_id,
  });
  return parsed.success
    ? { ok: true as const, job: parsed.data }
    : { ok: false as const, code: "PROVIDER_UNAVAILABLE" as const };
}

// These calls use only the request-scoped authenticated Supabase client.
export async function enqueueMemberJob(client: MemberClient, input: EnqueueInput) {
  const checked = enqueueInput.safeParse(input);
  if (!checked.success) return { ok: false as const, code: "INVALID_INPUT" as const };
  const { data, error } = await client
    .rpc("phase2_enqueue_job", {
      p_kind: checked.data.kind,
      p_resource_id: checked.data.resourceId,
      p_request_id: checked.data.requestId,
      p_idempotency_key: checked.data.idempotencyKey,
      ...(checked.data.notBefore ? { p_not_before: checked.data.notBefore } : {}),
    })
    .single();
  if (error) return { ok: false as const, code: databaseErrorCode(error.code) };
  return data ? parseJob(data) : { ok: false as const, code: "PROVIDER_UNAVAILABLE" as const };
}

export async function getMemberJob(client: MemberClient, jobId: string) {
  if (!id.safeParse(jobId).success) return { ok: false as const, code: "INVALID_INPUT" as const };
  const { data, error } = await client.rpc("phase2_get_job", { p_job_id: jobId }).maybeSingle();
  if (error) return { ok: false as const, code: databaseErrorCode(error.code) };
  return data ? parseJob(data) : { ok: false as const, code: "NOT_FOUND" as const };
}
