# Scripts

This directory contains repository maintenance and local-data preparation scripts.

`osm-discovery-extract.py` converts a local Geofabrik `.osm.pbf` extract into the normalized
LeadForge OSM dataset consumed by the Discovery provider. Install `pyosmium` in a temporary local
environment, keep both the PBF and generated JSON outside Git, and set
`LEADFORGE_OSM_DATASET_PATH` to the JSON file or a directory of JSON datasets. The web application
loads the normalized cache and never calls Overpass or repeatedly parses a PBF during a run.
