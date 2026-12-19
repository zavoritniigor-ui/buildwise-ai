# Catalogue data

Technical facts about materials, taken from manufacturers' official documents.

- Each file in `catalog/` covers one product system from one manufacturer.
- Every fact cites a document and a page. The documents themselves are not
  stored here; the file keeps their URL, version and SHA-256.
- Allowed values and the labels of job conditions come from `vocabulary.yaml`.
- `manufacturer.brand` is the name shoppers search for in stores.

## Parts of the house

`areas.yaml` lists the parts of a house a person can choose to renovate. For
each it keeps who may do the work, the Montreal permit question, the parts of
the Quebec Construction Code that govern it, hazards and grants. Every fact
cites the official page it was read from (`references`) or a code document in
`catalog/`, as a short summary in our own words. These facts follow the same
review as the catalogue: they stay `ai_extracted` until a person checks them.

`materials` picks, for an area, the build-ups from `buildups.yaml` and the
items from `items.yaml` its renovation takes. The panel lists them with the
layers of each build-up and the retailers' own searches for each item, so
choosing a part of the house brings up what to buy for it.

## Materials by use

`applications.yaml` sorts every type of material by where and what for it is
used, not by brand: groups (store departments) hold types, and each type says
what it is for, the rooms, spots, moisture and surfaces it suits, its limits,
how it goes on, where it must not go and the words to look for on the
package. Its `items` link it to `items.yaml`. `sources` name, field by field,
the manufacturer's sheet and its pages; a field without one is shown as an
estimate. Figures come only from the cited sheet. The app's "Materials by
use" panel filters the types by room and spot, and each item shows its type.
The plan and the order of the groups are in `HANDOFF.md`.

## Code requirements

`requirements.yaml` lists every rule of the building and plumbing codes that
the app checks: its article, sentence or table, the code PDF and page, the
parts of the house it belongs to, and the limits the check uses (a value, a
value per pipe size, or a table). The bathroom fan, lighting and plumbing
checks in `apps/web/src/ventilation.ts` and `apps/web/src/plumbing.ts` read
their limits and page numbers from here, and the "What are we renovating?"
panel lists them under "What the app checks". The export refuses a page past
the end of its document or an area that does not exist.

## Review

Facts start as `ai_extracted` and have no effect on compatibility verdicts.
A person approves a fact by comparing it with the cited page and setting
`status: human_verified`, `verified_by` and `verified_on`. Only approved facts
and rules reach the engine.

`docs/review-queue.md` lists every fact still to check, grouped by document
and page with a link to each page, so one page opened checks several facts. A
test keeps it current; regenerate it after changing the data:

```bash
cd apps/api && uv run python -m buildwise_api.catalog.review ../../data ../../docs/review-queue.md
```

## Import

```bash
cd apps/api && BUILDWISE_DATABASE_URL=postgresql+psycopg://... uv run python -m buildwise_api.catalog.seed ../../data
```

## Web snapshot

The web app has no server yet, so it reads a JSON snapshot of this folder and
runs the same rules in the browser. After changing any data file, regenerate
it; a test fails while it is out of date:

```bash
cd apps/api && uv run python -m buildwise_api.catalog.export ../../data ../web/src/generated/knowledge.json
```

`scenarios/` holds worked examples such as BW-001. When the snapshot is
exported, the Python engine computes each case's verdict, and the web engine's
tests must reach the same answers.
