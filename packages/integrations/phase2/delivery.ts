import type { ApprovalRef, DeliveryResult } from "../../shared/phase2/contracts";
import {
  approvalRef,
  idempotencyKey,
  recipient,
  suppressionKey,
  type Recipient,
} from "../../shared/phase2/schemas";

export type DeliveryIntent = {
  approval: ApprovalRef;
  destination: Recipient;
  contentFingerprint: string;
  idempotencyKey: string;
};

export type DeliveryAuthorization = {
  approval: ApprovalRef;
  destination: Recipient;
  contentFingerprint: string;
  active: boolean;
  suppressed: boolean;
  consentGranted: boolean;
};

export interface DeliveryProvider {
  deliver(intent: DeliveryIntent): Promise<DeliveryResult>;
}

function destinationKey(destination: Recipient): string {
  return `${destination.channel}:${suppressionKey(destination)}`;
}

// No transport exists in this adapter. Its authorization reader belongs to the fixture harness.
export function createFakeDeliveryProvider(
  readAuthorization: (draftId: string, version: number) => Promise<DeliveryAuthorization | null>,
  scenario: "accepted" | "failed" | "uncertain" = "accepted",
): DeliveryProvider {
  const receipts = new Map<string, { identity: string; result: DeliveryResult }>();
  const keys = new Map<string, string>();

  return {
    async deliver(intent) {
      const approval = approvalRef.safeParse(intent.approval);
      const destination = recipient.safeParse(intent.destination);
      if (
        !approval.success ||
        !destination.success ||
        !idempotencyKey.safeParse(intent.idempotencyKey).success ||
        !/^[a-f0-9]{64}$/.test(intent.contentFingerprint)
      ) {
        return { outcome: "blocked", safeCode: "INVALID_INTENT" };
      }

      const key = destinationKey(destination.data);
      const identity = JSON.stringify([
        approval.data.draftId,
        approval.data.version,
        key,
        intent.contentFingerprint,
      ]);
      const priorKey = keys.get(intent.idempotencyKey);
      if (priorKey && priorKey !== identity)
        return { outcome: "blocked", safeCode: "IDEMPOTENCY_CONFLICT" };

      let authorized: DeliveryAuthorization | null;
      try {
        authorized = await readAuthorization(approval.data.draftId, approval.data.version);
      } catch {
        return { outcome: "blocked", safeCode: "AUTHORIZATION_UNAVAILABLE" };
      }
      if (
        !authorized?.active ||
        authorized.approval.draftId !== approval.data.draftId ||
        authorized.approval.version !== approval.data.version ||
        authorized.approval.actorId !== approval.data.actorId ||
        authorized.approval.approvedAt !== approval.data.approvedAt ||
        destinationKey(authorized.destination) !== key ||
        authorized.contentFingerprint !== intent.contentFingerprint
      )
        return { outcome: "blocked", safeCode: "APPROVAL_REQUIRED" };
      if (authorized.suppressed) return { outcome: "blocked", safeCode: "SUPPRESSED" };
      if (!authorized.consentGranted) return { outcome: "blocked", safeCode: "CONSENT_REQUIRED" };

      // Recheck after the awaited authorization so simultaneous calls cannot use one key for two intents.
      const concurrentKey = keys.get(intent.idempotencyKey);
      if (concurrentKey && concurrentKey !== identity)
        return { outcome: "blocked", safeCode: "IDEMPOTENCY_CONFLICT" };
      keys.set(intent.idempotencyKey, identity);
      const approvalDestination = JSON.stringify([
        approval.data.draftId,
        approval.data.version,
        key,
      ]);
      const prior = receipts.get(approvalDestination);
      if (prior) {
        return prior.identity === identity
          ? { ...prior.result }
          : { outcome: "blocked", safeCode: "APPROVAL_REQUIRED" };
      }

      const result: DeliveryResult =
        scenario === "accepted"
          ? { outcome: "accepted", providerRef: `fake-${receipts.size + 1}` }
          : {
              outcome: scenario,
              safeCode: scenario === "uncertain" ? "OUTCOME_UNKNOWN" : "REJECTED",
            };
      receipts.set(approvalDestination, { identity, result });
      return { ...result };
    },
  };
}
