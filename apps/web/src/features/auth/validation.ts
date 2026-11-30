import { z } from "zod";

export const loginInput = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  password: z.string().min(1).max(1024),
});

// Allow only implemented protected destinations.
export function loginDestination(value: FormDataEntryValue | null | undefined) {
  return value === "/dashboard" ? value : "/dashboard";
}
