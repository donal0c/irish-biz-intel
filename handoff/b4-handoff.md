## b4 Handoff

What worked well
- Daily change queries and digest formatting are small, explicit, and easy to verify.
- The output shape matches the API contract cleanly, so the server routes can stay thin.

Any deviations from BEADS.md
- The digest header uses plain ASCII punctuation rather than emoji to stay consistent with the repo instruction to default to ASCII.

Bugs found and how fixed
- None in this bead so far.

API issues encountered
- None. Pure local DB formatting and filtering.

Recommended improvements for next bead
- Write `data/latest-diff.json` as part of the ingest or server workflow once the API surface is in place.
- Keep the UI change feed focused on a quick scan rather than mirroring the raw API one-to-one.

Quality self-assessment
- 8/10
