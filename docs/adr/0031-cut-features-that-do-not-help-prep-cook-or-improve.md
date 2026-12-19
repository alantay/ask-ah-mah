# ADR-0031 — Cut features that do not help prep, cook or improve

**Status:** Accepted (December 2026)

## Context

The owner's recent home cooks used ChatGPT voice, not this app. The reasons given were that the app is slow or fiddly and its recipes are not trusted. What they want from it is to become a more skilled cook; pantry accuracy, shopping and deciding what to cook were not chosen as problems.

## Decision

A feature stays only if it helps the owner prep, cook or improve. Removed:

- Shopping List, Market Tips and Storage Tips.
- The Checklist block, the makeable fork, and pantry matching on recipe and suggestion cards (counts, carts, reconcile).
- Stock recipe photos: they were never the cook's dish.
- The splash screen's 700 ms minimum.

A named dish now gets its real recipe straight away, with `note` fields for what is not in the pantry. Ah Mah never bends it to fit an incomplete pantry record.

This supersedes ADR-0013 to ADR-0017 and ADR-0026 (checklist) in full, and the matching and reconcile parts of ADR-0027 and ADR-0029. Pantry-row identity (`canonicalKey`) and pantry-first answers to substitution questions (ADR-0028) remain.

## Consequences

- Code is deleted, but database tables, columns and rows are kept, so the features can be restored from git. Dropping them is a separate decision.
- Old conversations still contain `checklist` fences. `stripFences` hides them.
- CONTEXT.md still defines terms for the removed features; they are historical.
