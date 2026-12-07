import { expect, it } from "vitest";
import { handoffControls, reportedSendTime } from "./handoff";

const claimed = {
  handoff_state: "claimed",
  owns_handoff: true,
  consent: true,
  suppressed: false,
} as const;

it("offers copy and normal completion only to the nonsuppressed owner", () => {
  expect(handoffControls(claimed).canSend).toBe(true);
  expect(handoffControls({ ...claimed, owns_handoff: false }).canSend).toBe(false);
  expect(handoffControls({ ...claimed, suppressed: true }).canSend).toBe(false);
});

it("keeps unresolved and reconciled handoffs out of the claim flow", () => {
  const uncertain = {
    ...claimed,
    handoff_state: "reconciliation_required",
    suppressed: true,
  } as const;
  expect(handoffControls(uncertain)).toMatchObject({
    canClaim: false,
    canSend: false,
    canReconcile: true,
  });
  expect(handoffControls({ ...uncertain, owns_handoff: false }).canReconcile).toBe(false);
  expect(handoffControls({ ...uncertain, handoff_state: "reconciled" })).toMatchObject({
    canClaim: false,
    canSend: false,
    canReconcile: false,
    terminal: true,
  });
  expect(handoffControls({ ...claimed, handoff_state: "released" }).canClaim).toBe(true);
});

it("interprets a reported send as an explicit IST local time", () => {
  expect(reportedSendTime("2026-12-07T15:20")).toBe("2026-12-07T15:20:00+05:30");
  expect(reportedSendTime("2026-12-07T15:20:35")).toBe("2026-12-07T15:20:35+05:30");
  expect(reportedSendTime("2026-02-30T15:20")).toBeNull();
  expect(reportedSendTime("2026-12-07T15:20Z")).toBeNull();
});
