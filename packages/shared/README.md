# Shared Package

This package is reserved for genuinely cross-app types and utilities.

The shared database contract is generated from PostgreSQL into `database.types.ts`. See the [generation workflow](../../docs/database/MIGRATION_GUIDELINES.md). Keep feature-specific models in the owning module.
