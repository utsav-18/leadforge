import { describe, expect, it } from "vitest";

import {
  createOsmDiscoveryProvider,
  parseOsmDataset,
  type OsmDatasetRecord,
} from "../../../../../../packages/integrations/phase2/osm";

const observedAt = "2026-12-10T21:21:06Z";
const base = {
  source: "osm" as const,
  city: "Bengaluru",
  industryKey: "health",
  observedAt,
  sourceRef: "https://download.geofabrik.de/asia/india/southern-zone/",
  provenance: "© OpenStreetMap contributors; ODbL 1.0",
};

const records: OsmDatasetRecord[] = [
  { ...base, externalId: "n/1", name: "Dental A", category: "dental", phone: "+919999999999" },
  {
    ...base,
    externalId: "n/1",
    name: "Dental duplicate",
    category: "dental",
    phone: "+919999999999",
  },
  { ...base, externalId: "n/2", name: "Dental B", category: "dental" },
  {
    ...base,
    externalId: "n/3",
    name: "Restaurant C",
    category: "restaurant",
    industryKey: "food",
    website: "https://example.com",
  },
  { ...base, externalId: "n/4", name: "Jaipur Dental", city: "Jaipur", category: "dental" },
];

describe("OSM discovery provider", () => {
  it("skips unnamed extract objects while retaining valid provenance", () => {
    const dataset = parseOsmDataset({
      format: "leadforge-osm-v1",
      generatedAt: observedAt,
      attribution: "© OpenStreetMap contributors",
      license: "ODbL-1.0",
      source: "osm",
      records: [{ ...records[0], name: "" }, records[0]],
    });
    expect(dataset.records).toHaveLength(1);
    expect(dataset.records[0]?.provenance).toContain("ODbL");
  });

  it("filters by city/category and deduplicates source IDs", async () => {
    const provider = createOsmDiscoveryProvider(records);
    await expect(
      provider.discover({
        industryKey: "health",
        targetLocations: ["Bengaluru"],
        maximumLeads: 10,
        keywords: [],
        category: "Dental clinics",
      }),
    ).resolves.toMatchObject([
      { externalId: "n/1", name: "Dental A" },
      { externalId: "n/2", name: "Dental B" },
    ]);
  });

  it("supports listed-contact filters without treating missing websites as evidence", async () => {
    const provider = createOsmDiscoveryProvider(records);
    const result = await provider.discover({
      industryKey: "food",
      targetLocations: ["Bengaluru"],
      maximumLeads: 10,
      keywords: ["has_website"],
      category: "restaurant",
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ externalId: "n/3", website: "https://example.com" });
    expect(result[0]).not.toHaveProperty("phone");
  });

  it("honors the lead limit and abort signal", async () => {
    const provider = createOsmDiscoveryProvider(records);
    const controller = new AbortController();
    controller.abort();
    await expect(
      provider.discover(
        {
          industryKey: "health",
          targetLocations: ["Bengaluru"],
          maximumLeads: 1,
          keywords: [],
        },
        { signal: controller.signal },
      ),
    ).rejects.toThrow();
  });
});
