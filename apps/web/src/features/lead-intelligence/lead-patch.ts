import { z } from "zod";
import { id, transitionInput } from "../../../../../packages/shared/phase2/schemas";

const leadFieldsPatch = z
  .strictObject({
    expectedUpdatedAt: transitionInput.shape.expectedUpdatedAt,
    assignedTo: id.nullable().optional(),
    notes: z.string().trim().max(3000).nullable().optional(),
  })
  .refine(({ assignedTo, notes }) => assignedTo !== undefined || notes !== undefined, {
    message: "Supply an assignment or notes.",
  });

export const leadPatch = z.union([transitionInput, leadFieldsPatch]);
export type LeadPatch = z.infer<typeof leadPatch>;
