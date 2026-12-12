import type { DiscoveryCandidate } from "../../../../../../packages/shared/phase2/contracts";
import { createMockDiscoveryProvider } from "../../../../../../packages/integrations/phase2/discovery";
import { getOsmDiscoveryProvider } from "./osm-provider";

const observedAt = "2026-12-01T00:00:00Z";

function business(
  externalId: string,
  name: string,
  city: string,
  industryKey: string,
  category: string,
  website?: string,
): DiscoveryCandidate {
  return {
    source: "fixture",
    externalId,
    name,
    city,
    category,
    industryKey,
    observedAt,
    ...(website && { website }),
  };
}

/**
 * Synthetic businesses for local discovery. Names and `.example.invalid` sites are fictional.
 * The catalog includes a repeated identity and businesses without websites on purpose.
 */
export const fixtureCatalog: readonly DiscoveryCandidate[] = [
  business("dent-001", "Fixture Smile Studio", "Jaipur", "health", "Dental clinics"),
  business(
    "dent-002",
    "Sample Family Dental",
    "Jaipur",
    "health",
    "Dental clinics",
    "https://family-dental.example.invalid/",
  ),
  business("dent-001", "Fixture  Smile Studio", "Jaipur", "health", "Dental clinics"),
  business("dent-003", "Demo Bright Teeth", "Pune", "health", "Dental clinics"),
  business("phys-004", "Sample Physio Point", "Pune", "health", "Physiotherapy clinics"),
  business("cafe-005", "Fixture Chai Corner", "Jaipur", "food", "Cafes"),
  business(
    "cafe-006",
    "Sample Bean House",
    "Pune",
    "food",
    "Cafes",
    "https://bean-house.example.invalid/",
  ),
  business("bake-007", "Demo Daily Bakery", "Jaipur", "food", "Bakeries"),
  business("salon-008", "Fixture Glow Salon", "Jaipur", "beauty", "Hair salons"),
  business("salon-009", "Sample Style Lounge", "Pune", "beauty", "Hair salons"),
  business("gym-010", "Demo Iron Gym", "Jaipur", "fitness", "Gyms"),
  business("book-011", "Example Books", "Example City", "retail", "Bookshops"),
  business("tutor-012", "Fixture Maths Tutors", "Pune", "education", "Tutoring centres"),
  business("auto-013", "Sample Auto Care", "Jaipur", "automotive", "Car repair"),
  business("plumb-014", "Demo Plumbing Co", "Pune", "home-services", "Plumbers"),
];

export function getDiscoveryProvider(source: string) {
  if (source === "fixture") return createMockDiscoveryProvider(fixtureCatalog);
  if (source === "osm") return getOsmDiscoveryProvider();
  return null;
}
