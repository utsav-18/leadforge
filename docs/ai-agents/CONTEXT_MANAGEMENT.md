# Context Management

Agents should maintain only the context needed for the assigned task and use project documents as the durable source of truth.

## Read in priority

1. `AGENTS.md`
2. `PROJECT_CONTEXT.md`
3. `TEAM.md`
4. Relevant architecture and feature documents
5. Existing implementation

## Preserve in handoffs

- Task objective and acceptance criteria
- API and database contracts
- Modified files
- Assumptions and unresolved decisions
- Test status
- Remaining work

Do not copy implementation history into multiple documents. Link the source and update stale information.
