#!/usr/bin/env python3
"""Build a reusable LeadForge OSM dataset from a local Geofabrik PBF extract.

The output is a normalized JSON cache with source provenance and ODbL attribution. It must remain
outside Git. Install pyosmium in a local environment before running this script.
"""

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import osmium


def value(tags, *keys):
    for key in keys:
        value = tags.get(key)
        if value:
            return str(value).strip()
    return ""


def category(tags):
    amenity = value(tags, "amenity").lower()
    shop = value(tags, "shop").lower()
    leisure = value(tags, "leisure").lower()
    if amenity == "dentist" or value(tags, "healthcare").lower() == "dentist":
        return "dental"
    if amenity in {"restaurant", "fast_food", "cafe"}:
        return "restaurant"
    if shop in {"hairdresser", "beauty", "beauty_shop"} or amenity == "beauty":
        return "salon"
    if amenity == "gym" or leisure in {"fitness_centre", "sports_centre"}:
        return "gym"
    return ""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--city", required=True)
    parser.add_argument("--bbox", required=True, help="left,bottom,right,top")
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--extract-timestamp", required=True)
    args = parser.parse_args()
    left, bottom, right, top = (float(part) for part in args.bbox.split(","))
    records = []

    for obj in osmium.FileProcessor(str(args.input)).with_locations().with_filter(
        osmium.filter.KeyFilter("amenity", "shop", "leisure", "healthcare")
    ):
        item_category = category(obj.tags)
        if not item_category:
            continue
        point = getattr(obj, "location", None) or getattr(obj, "center", None)
        if point is None or not point.valid() or not (bottom <= point.lat <= top and left <= point.lon <= right):
            continue
        website = value(obj.tags, "website", "contact:website")
        phone = value(obj.tags, "phone", "contact:phone")
        name = value(obj.tags, "name", "name:en")
        if not name:
            continue
        record = {
            "source": "osm",
            "externalId": f"{obj.type_str()}/{obj.id}",
            "name": name,
            "city": args.city,
            "category": item_category,
            "industryKey": {"dental": "health", "restaurant": "food", "salon": "beauty", "gym": "fitness"}[item_category],
            "observedAt": args.extract_timestamp,
            "sourceRef": args.source_url,
            "provenance": "© OpenStreetMap contributors; ODbL 1.0; Geofabrik regional extract",
        }
        if website.startswith(("http://", "https://")):
            record["website"] = website
        if phone:
            compact = "".join(char for char in phone if char.isdigit() or char == "+")
            if compact.startswith("+") and compact[1:].isdigit() and 8 <= len(compact[1:]) <= 14:
                record["phone"] = compact
        records.append(record)

    payload = {
        "format": "leadforge-osm-v1",
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL-1.0",
        "source": "osm",
        "records": records,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"records": len(records), "output": str(args.output)}))


if __name__ == "__main__":
    main()
