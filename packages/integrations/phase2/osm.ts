import type { DiscoveryCandidate } from "../../shared/phase2/contracts";
import { discoveryCandidate } from "../../shared/phase2/schemas";
import type { DiscoveryProvider } from "./discovery";

export type OsmDatasetRecord = DiscoveryCandidate & {
  phone?: string;
  sourceRef: string;
  provenance: string;
};
export type OsmDataset = {
  format: "leadforge-osm-v1";
  generatedAt: string;
  attribution: string;
  license: "ODbL-1.0";
  source: "osm";
  records: OsmDatasetRecord[];
};

function validUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseOsmDataset(value: unknown): OsmDataset {
  if (!value || typeof value !== "object") throw new Error("Invalid OSM dataset");
  const input = value as Record<string, unknown>;
  if (
    input.format !== "leadforge-osm-v1" ||
    typeof input.generatedAt !== "string" ||
    typeof input.attribution !== "string" ||
    !input.attribution.toLowerCase().includes("openstreetmap") ||
    input.license !== "ODbL-1.0" ||
    input.source !== "osm" ||
    !Array.isArray(input.records) ||
    input.records.length > 250_000
  )
    throw new Error("Invalid OSM dataset metadata");
  const records: OsmDatasetRecord[] = [];
  for (const record of input.records) {
    if (!record || typeof record !== "object") continue;
    try {
      const item = record as Record<string, unknown>;
      const candidate = discoveryCandidate.parse({
        source: item.source,
        externalId: item.externalId,
        name: item.name,
        observedAt: item.observedAt,
        ...(item.city !== undefined ? { city: item.city } : {}),
        ...(item.category !== undefined ? { category: item.category } : {}),
        ...(item.industryKey !== undefined ? { industryKey: item.industryKey } : {}),
        ...(item.website !== undefined ? { website: item.website } : {}),
      });
      const sourceRef = item.sourceRef;
      const provenance = item.provenance;
      if (
        candidate.source !== "osm" ||
        !validUrl(sourceRef) ||
        typeof provenance !== "string" ||
        provenance.trim().length === 0 ||
        (item.phone !== undefined &&
          (typeof item.phone !== "string" || !/^\+[1-9]\d{1,14}$/.test(item.phone)))
      )
        continue;
      records.push({
        ...candidate,
        ...(typeof item.phone === "string" ? { phone: item.phone } : {}),
        sourceRef,
        provenance: provenance.trim(),
      });
    } catch {
      // Regional extracts can contain unnamed or incomplete map objects; they are not businesses.
    }
  }
  return {
    format: "leadforge-osm-v1",
    generatedAt: input.generatedAt,
    attribution: input.attribution,
    license: "ODbL-1.0",
    source: "osm",
    records,
  };
}

const filterTokens = new Set(["has_phone", "has_website"]);
function textMatches(record: OsmDatasetRecord, terms: readonly string[]): boolean {
  if (terms.length === 0) return true;
  const text = [record.name, record.category, record.city, record.industryKey]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return terms.some((term) => text.includes(term));
}
function categoryMatches(record: OsmDatasetRecord, category: string | undefined): boolean {
  if (!category) return true;
  const requested = category.trim().toLowerCase();
  if (!requested) return true;
  const terms = [requested, requested.split(/\s+/u)[0] ?? requested];
  return [record.category, record.name, record.industryKey]
    .filter((value): value is string => Boolean(value))
    .some((value) => terms.some((term) => value.toLowerCase().includes(term)));
}

/** Reads a pre-extracted local OSM dataset; no public Overpass request is made at runtime. */
export function createOsmDiscoveryProvider(
  records: readonly OsmDatasetRecord[],
): DiscoveryProvider {
  const normalized = records
    .map(
      (record) =>
        parseOsmDataset({
          format: "leadforge-osm-v1",
          generatedAt: record.observedAt,
          attribution: "OpenStreetMap contributors",
          license: "ODbL-1.0",
          source: "osm",
          records: [record],
        }).records[0],
    )
    .filter((record): record is OsmDatasetRecord => record !== undefined);
  return {
    async discover(request, { signal } = {}) {
      signal?.throwIfAborted();
      const locations = new Set(
        request.targetLocations.map((location) => location.trim().toLowerCase()),
      );
      const rawTerms = request.keywords.map((keyword) => keyword.trim().toLowerCase());
      const terms = rawTerms.filter((keyword) => !filterTokens.has(keyword));
      const wantsPhone = request.filters?.hasPhone ?? rawTerms.includes("has_phone");
      const wantsWebsite = request.filters?.hasWebsite ?? rawTerms.includes("has_website");
      const seen = new Set<string>();
      const results: OsmDatasetRecord[] = [];
      for (const record of normalized) {
        signal?.throwIfAborted();
        if (results.length >= Math.min(100, request.maximumLeads)) break;
        if (!locations.has(record.city?.toLowerCase() ?? "")) continue;
        if (!categoryMatches(record, request.category) || !textMatches(record, terms)) continue;
        if (wantsPhone && !record.phone) continue;
        if (wantsWebsite && !record.website) continue;
        if (seen.has(record.externalId)) continue;
        seen.add(record.externalId);
        results.push({ ...record });
      }
      return results;
    },
  };
}

export type { DiscoveryProvider } from "./discovery";
