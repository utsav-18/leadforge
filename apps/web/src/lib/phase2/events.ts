import type { Database } from "@leadforge/database";

import { activityEvent } from "../../../../../packages/shared/phase2/events";

type EventRow = Database["public"]["Tables"]["events"]["Row"];

// Only events written through a trusted operation can reach this mapper via the member read policy.
export function readPhase2Activity(row: EventRow) {
  if (row.origin !== "activity") return null;
  const event = activityEvent.safeParse({
    id: row.id,
    type: row.event_type,
    version: row.version,
    occurredAt: row.created_at,
    resourceId: row.resource_id,
    leadId: row.lead_id ?? undefined,
    actorId: row.actor_id ?? undefined,
    requestId: row.request_id,
    metadata: row.metadata,
  });
  return event.success ? event.data : null;
}
