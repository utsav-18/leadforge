import { z } from "zod";

import type { Database } from "@leadforge/database";

import {
  campaignInput,
  id,
  lookupKey,
  name,
  timestamp,
} from "../../../../../packages/shared/phase2/schemas";

export type CampaignStatus = Database["public"]["Enums"]["campaign_status"];
type CampaignRow = Database["public"]["Tables"]["campaigns"]["Row"];

export const campaignStatuses = [
  "draft",
  "active",
  "paused",
  "completed",
  "archived",
] as const satisfies readonly CampaignStatus[];

// Mirrors leadforge_private.discovery_check_campaign_update; the database remains authoritative.
const campaignTransitions: Record<CampaignStatus, readonly CampaignStatus[]> = {
  draft: ["active", "archived"],
  active: ["paused", "completed"],
  paused: ["active", "archived"],
  completed: ["archived"],
  archived: [],
};

export function canTransitionCampaign(from: CampaignStatus, to: CampaignStatus): boolean {
  return campaignTransitions[from].includes(to);
}

export function nextCampaignStatuses(from: CampaignStatus): readonly CampaignStatus[] {
  return campaignTransitions[from];
}

export function isCampaignConfigEditable(status: CampaignStatus): boolean {
  return status === "draft" || status === "paused";
}

// Runtime allowlists. Real providers join this list only after their ADR is approved.
export const discoverySources = [
  { key: "fixture", label: "Synthetic fixtures" },
  { key: "csv", label: "Reviewed CSV import" },
  { key: "osm", label: "OpenStreetMap regional dataset" },
] as const;

export const industries = [
  { key: "retail", label: "Retail" },
  { key: "food", label: "Food and drink" },
  { key: "health", label: "Health and clinics" },
  { key: "beauty", label: "Beauty and salons" },
  { key: "fitness", label: "Fitness" },
  { key: "home-services", label: "Home services" },
  { key: "professional-services", label: "Professional services" },
  { key: "hospitality", label: "Hospitality" },
  { key: "education", label: "Education and tutoring" },
  { key: "automotive", label: "Automotive" },
] as const;

const sourceKeys = new Set<string>(discoverySources.map((source) => source.key));
const industryKeys = new Set<string>(industries.map((industry) => industry.key));

export function industryLabel(key: string | null): string {
  return industries.find((industry) => industry.key === key)?.label ?? "Any industry";
}

export function sourceLabel(key: string): string {
  return discoverySources.find((source) => source.key === key)?.label ?? key;
}

const allowedSource = lookupKey.refine((key) => sourceKeys.has(key), "Unsupported source");
const allowedIndustry = lookupKey.refine((key) => industryKeys.has(key), "Unsupported industry");
const locations = campaignInput.shape.targetLocations;
const maximumLeads = campaignInput.shape.maximumLeads;

export const createCampaignInput = campaignInput.extend({
  industryKey: allowedIndustry,
  discoverySource: allowedSource,
});
export type CreateCampaignInput = z.infer<typeof createCampaignInput>;

export const updateCampaignInput = z
  .strictObject({
    expectedUpdatedAt: timestamp,
    name: name.optional(),
    niche: name.optional(),
    industryKey: allowedIndustry.optional(),
    discoverySource: allowedSource.optional(),
    targetLocations: locations.optional(),
    maximumLeads: maximumLeads.optional(),
    status: z.enum(campaignStatuses).optional(),
  })
  .refine((input) => Object.keys(input).length > 1, "Change at least one field");
export type UpdateCampaignInput = z.infer<typeof updateCampaignInput>;

export function hasConfigChanges(input: UpdateCampaignInput): boolean {
  return (
    input.name !== undefined ||
    input.niche !== undefined ||
    input.industryKey !== undefined ||
    input.discoverySource !== undefined ||
    input.targetLocations !== undefined ||
    input.maximumLeads !== undefined
  );
}

export const campaignSummary = z.strictObject({
  id,
  name: z.string(),
  niche: z.string(),
  industryKey: z.string().nullable(),
  discoverySource: z.string(),
  targetLocations: z.array(z.string()),
  maximumLeads: z.number().int(),
  status: z.enum(campaignStatuses),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type CampaignSummary = z.infer<typeof campaignSummary>;

export function toCampaignSummary(row: CampaignRow): CampaignSummary {
  return {
    id: row.id,
    name: row.name,
    niche: row.niche,
    industryKey: row.industry_key,
    discoverySource: row.discovery_source,
    targetLocations: row.target_locations,
    maximumLeads: row.maximum_leads,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const listCampaignsQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).max(512).optional(),
  status: z.enum(campaignStatuses).optional(),
});
export type ListCampaignsQuery = z.infer<typeof listCampaignsQuery>;
