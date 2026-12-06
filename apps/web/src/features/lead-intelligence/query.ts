import { z } from "zod";
import { id, pageQuery, stage } from "../../../../../packages/shared/phase2/schemas";

export const leadListQuery = pageQuery.extend({
  limit: z
    .string()
    .regex(/^[1-9][0-9]{0,2}$/)
    .transform(Number)
    .pipe(pageQuery.shape.limit.unwrap())
    .optional(),
  stage: stage.optional(),
  assignedTo: id.optional(),
  q: z.string().trim().min(1).max(120).optional(),
  sort: z.enum(["newest", "oldest", "score"]).optional(),
});

export type LeadListQuery = z.infer<typeof leadListQuery>;
