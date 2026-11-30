# ADR-008 — Active team membership

**Status** Proposed for team review. Implemented in the Phase 1 change.

Keep approval in an active profile managed by database maintainers. All approved developers have the same application permissions. Server authorization verifies the Auth user and profile near protected data, while RLS independently checks membership. This requires a live lookup and allows access to be revoked without waiting for a JWT to expire.

The trusted maintainer can manage membership and retain security audit records. The application uses user sessions and a public key. Client roles cannot write event records or modify memberships.
