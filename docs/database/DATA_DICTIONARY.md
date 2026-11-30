# Proposed Data Dictionary

This file provides naming context for proposed database entities. It is not a production schema.

## Common fields

- `id`: stable internal identifier
- `created_at`: record creation time
- `updated_at`: latest record change
- `created_by`: internal team user responsible when applicable
- `status`: explicitly defined lifecycle state
- `source`: data provider or collection method
- `source_reference`: provider-specific identifier

## Entity terms

- **Business:** normalized company or local-business information.
- **Lead:** the team's qualification record associated with a business.
- **Lead signal:** evidence used for enrichment or scoring.
- **Campaign:** internal search or outreach effort.
- **Message:** a draft or external outreach record.
- **Reply:** an received or detected response.
- **Demo:** a sample website and its generated asset state.
- **Proposal:** a commercial offer for an interested prospect.
- **Project:** accepted freelance work.
- **Event:** auditable workflow or provider event.
- **Do-not-contact:** opt-out or stop record.

Final column names and types belong in migrations and must be reviewed before implementation.
