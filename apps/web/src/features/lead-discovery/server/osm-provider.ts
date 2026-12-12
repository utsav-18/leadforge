import { readdirSync, readFileSync, statSync } from "node:fs";

import {
  createOsmDiscoveryProvider,
  parseOsmDataset,
  type OsmDatasetRecord,
} from "../../../../../../packages/integrations/phase2/osm";
import type { DiscoveryProvider } from "../../../../../../packages/integrations/phase2/discovery";

type CachedDataset = { path: string; fingerprint: string; records: readonly OsmDatasetRecord[] };
let cached: CachedDataset | null = null;

function datasetPath(): string | null {
  const value = process.env.LEADFORGE_OSM_DATASET_PATH?.trim();
  return value ? value : null;
}

export function loadOsmDataset(path = datasetPath()): readonly OsmDatasetRecord[] {
  if (!path) throw new Error("OSM dataset is not configured");
  const stat = statSync(path);
  const files = stat.isDirectory()
    ? readdirSync(path)
        .filter((name) => name.endsWith(".json"))
        .sort()
        .map((name) => `${path}/${name}`)
    : [path];
  const fingerprint = files.map((file) => `${file}:${statSync(file).mtimeMs}`).join("|");
  if (cached?.path === path && cached.fingerprint === fingerprint) return cached.records;
  const records = files.flatMap(
    (file) => parseOsmDataset(JSON.parse(readFileSync(file, "utf8"))).records,
  );
  cached = { path, fingerprint, records };
  return records;
}

export function getOsmDiscoveryProvider(): DiscoveryProvider | null {
  const path = datasetPath();
  if (!path) return null;
  try {
    return createOsmDiscoveryProvider(loadOsmDataset(path));
  } catch {
    return null;
  }
}

export function resetOsmDatasetCache(): void {
  cached = null;
}
