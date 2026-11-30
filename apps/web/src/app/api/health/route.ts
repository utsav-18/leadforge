import { z } from "zod";
import { NextResponse } from "next/server";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("leadforge-web"),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export function GET() {
  const response: HealthResponse = {
    status: "ok",
    service: "leadforge-web",
  };

  healthResponseSchema.parse(response);
  return NextResponse.json(response, { status: 200 });
}
