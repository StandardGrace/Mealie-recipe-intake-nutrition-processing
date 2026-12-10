# Technical Design

This document covers how the system is put together, what each workflow does and writes, the patterns that keep it running unattended, and the decisions (and bugs) that shaped it. For the overview, setup steps and the story behind the project, see the [README](../README.md).

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    D[Google Drive Inbox<br/>Docs, PDFs, scans, photos, Word]
    U[Recipes added in Mealie<br/>by URL or by hand]
  end
  subgraph n8n["n8n (homelab)"]
    I[Drive Inbox intake<br/>2:00]
    C[Nightly recipe care<br/>3:00]
    P[Recipe photos<br/>4:30]
    A[Recipe system alerts]
  end
  M[(Mealie)]
  O[Ollama<br/>qwen3:8b · qwen3-vl:8b-instruct]
  S[Stirling PDF]
  N[Canadian Nutrient File API]
  X[SearXNG]
  K[Uptime Kuma]
  DC[Discord]

  D --> I --> M
  U --> M
  M --> C --> M
  M --> P --> M
  I -.-> O & S
  C -.-> O & N
  P -.-> O & X
  I & C & P -- end of run --> A
  A -- check-in --> K
  A -- problems / crashes --> DC
  K -- missed check-in / Mealie down --> DC
```

The three recipe workflows run an hour or more apart and in this order on purpose. The intake creates recipes. Nightly care then fills in their tags, servings, conversions and nutrition. Photos runs last, so a newly imported recipe gets its photo the same night. Each one only ever adds to a recipe or updates its own notes, and re-reads the recipe from Mealie just before saving, so they never undo each other's work.

Everything that needs AI runs on Ollama on the same server:

| Model | Used for |
|---|---|
| `qwen3:8b` | Splitting multi-recipe documents, turning text into structured recipes, tagging, estimating servings, matching ingredients to nutrient-database foods |
| `qwen3-vl:8b-instruct` | Reading scanned pages, judging candidate photos, finding and checking the food photo on a scanned page |

## The workflows

### Drive Inbox intake (`workflows/drive-inbox-intake.json`, 2:00)

1. **Choose files.** Lists the Drive Inbox and skips any file whose ID already appears in a recipe's source link, so nothing is imported twice even if a file can't be moved afterwards.
2. **Get text out of each file:**
   - Google Docs are exported as plain text.
   - PDFs go through Stirling PDF's text extraction. Word files and photos are converted to PDF first.
   - If there's almost no text (fewer than 60 letters), it's a scan. Each page is turned into a 200 dpi image and the vision model transcribes it, one request per page with a 16k context window.
   - If the vision model fails or gets cut off on any page, the whole file falls back to Stirling's OCR.
3. **Plan.** Works out whether the file holds one recipe or several. Cheap checks run first (repeated "Servings", "Nutrition" or time lines), and the AI decides when it's unclear. Scans always go to the AI.
4. **Read each recipe.** The AI turns each recipe's own section of the text into a structured recipe. A "version" of a base recipe (as in "5 Ways" documents) also gets the shared base text. If an answer is cut off or unreadable, a second attempt runs with the model's thinking mode switched.
5. **Save each file's recipes.** Creates every recipe, adds "Related recipes" links between recipes from the same file, and fills them in. If any recipe from a file fails, the ones that were made are deleted again and the file stays in the Inbox for the next night, so nothing is left half-imported.
6. **Photo,** for files with one recipe:
   - **Saved web page:** Stirling extracts the embedded images, and the biggest photo-shaped one is used. Tagged **Photo: Online**.
   - **Scan or photo:** each page is sent to the vision model, which returns the food photo's position as a box on a 0–1000 scale. The biggest sensible box is cropped out with n8n's Edit Image node (GraphicsMagick). The vision model then checks the crop is a real, complete food photo with no block of recipe text in it. Tagged **Photo: Scan**.
7. **File handled.** Moves the file to the Imported folder, or renames it "✓ Imported – …" if Drive won't allow the move.

Recipes read from scans are tagged **Needs Review**, with a note to check amounts against the original.

### Nightly recipe care (`workflows/nightly-recipe-care.json`, 3:00)

1. **Load every recipe,** one at a time: each request waits for Mealie's answer before the next is sent. After 5 failed loads in a row, the rest are skipped rather than each waiting out its timeout. Any that fail get a second try the same way, with a longer timeout, after a 30-second pause.
2. **Find work.** Each recipe's ingredient lines and serving count are hashed (FNV-1a) into a fingerprint stored in the recipe's `extras`:
   - **New recipe** (no fingerprint): tags, servings estimate, conversions and nutrition.
   - **Changed recipe** (fingerprint differs): conversions and nutrition are redone.
   - **Nutrition lookup failed last time:** nutrition is retried.
   - A recipe with no ingredients yet (still being typed in) is left for another night.
3. **Tags and servings** (new recipes only). The AI picks tags from Mealie's existing tag list. Tags are only ever added, never removed. If the recipe doesn't state servings, the AI estimates them, tags the recipe **Servings Estimated**, and writes what it guessed in an "Added automatically" note.
4. **Conversions.** Adds the other unit system beside each amount, such as `2 cups flour (≈ 250 g)`. If the recipe changed, old conversions are stripped first.
5. **Nutrition:**
   - If a *new* recipe came with its own nutrition (from its website, or typed in), those numbers are kept and only rated.
   - Otherwise the AI matches each ingredient to a food in Health Canada's Canadian Nutrient File, converts amounts to grams, and the workflow adds up the nutrients and divides by servings.
   - Printed per-serving values in a cookbook win over the calculation.
   - **Rating:** net carbs (carbohydrate minus fibre) per serving are compared with the limit for the recipe's meal type: 45 g for Breakfast, Lunch, Dinner, Soup & Stew and Salad, and 15 g for everything else. The **Diabetic-friendly** tag is added or removed to match. Recipes with unmatched ingredients or unknown servings are marked "Not rated" instead of guessed.
6. **Save** (see "Saving safely" below). Then record the new fingerprint, but only once nutrition isn't pending, so a failed lookup gets retried the next night.

### Recipe photos (`workflows/recipe-photos.json`, 4:30)

1. **Tag fixes.** A recipe with a photo but no photo tag gets **Photo: Online** if it was imported from a website, otherwise **Photo: Ours**.
2. **Pick recipes:**
   - recipes with no photo, plus any tagged **REPLACE-Photo**, loaded from Mealie one at a time like nightly care's (5 failures in a row skip the rest, then a second try)
   - replacements first, then newest first, up to `maxPerRun` a night
   - a recipe whose last search found nothing waits `retryAfterDays` (30) before it's tried again
3. **Search** SearXNG for "<recipe name> recipe".
4. **Rank candidates:**
   - Results whose page title shares words with the recipe name (usually a recipe page for that dish) come first. Generic photo sites, whose titles only describe the picture, come after.
   - Pinterest (collages) and video and social sites are skipped, as are WebP files (Ollama can't open them) and any photo already used on another recipe.
   - For a replacement, the page the wrong photo came from is skipped too.
5. **Download and check.** The top 4 candidates that are real JPG or PNG files of a sensible size and shape go to the vision model. It first describes the food it sees (`dish_seen`), then answers: is it a real food photo, a single dish, and clearly this recipe? A different kind of food, raw ingredients or a vague "plate of food" counts as no.
6. **Save.** The best passing photo is uploaded. The recipe gets **Photo: Online**, a "Photo" note with the source page and what the model saw, and the **REPLACE-Photo** tag is removed.

### Recipe system alerts (`workflows/recipe-system-alerts.json`)

Three ways in:

- **Run finished** (webhook `POST /webhook/recipe-alerts`): each recipe workflow sends its result here at the end of a real run (never in preview). The alerts workflow:
  - checks in with that workflow's Uptime Kuma push monitor
  - posts to Discord if the run listed problems: a file that wasn't imported, a recipe that didn't save, recipes Mealie wouldn't send, or most photo searches failing the same way (SearXNG or Ollama probably down)
- **Workflow crashed** (n8n Error Trigger): set as each recipe workflow's **Error Workflow**. It posts the workflow, the step and the error.
- **Send a test alert:** a manual test of the Discord connection.

If Discord or Kuma can't be reached, it waits 5 minutes and tries once more. That covers my router's weekly reboot. The Discord webhook and Kuma links live only in this workflow, so re-importing the other workflows never wipes them.

The Kuma push monitors use a 26-hour heartbeat. Missing one nightly check-in raises an alert, which also covers n8n being down or a schedule being switched off.

## What gets written to Mealie

| Where | What | Written by |
|---|---|---|
| Notes: **Nutrition (estimated)** | Per-serving nutrition, net carbs, the rating and how it was worked out | Nightly care |
| Notes: **Added automatically** | Tags and servings the AI added, so a person can check them | Nightly care |
| Notes: **Estimated / to check** | What to double-check on a recipe read from a scan | Intake |
| Notes: **Related recipes** | Links between recipes that came from the same file | Intake |
| Notes: **Source** | The Drive file a recipe came from | Intake |
| Notes: **Photo** | Where a photo came from and what the AI saw in it | Photos |
| `extras.nightly_fp` | Ingredients-and-servings fingerprint | Nightly care |
| `extras.nightly_tagged` | `yes` once tagged; `retry` if the AI didn't answer | Nightly care |
| `extras.nightly_save` | A per-save mark used to tell whether a save landed | Nightly care |
| `extras.photo_search` | `found:`, `none:` or `failed:` plus the date | Photos |
| `extras.intake_file_id` | The Drive file ID a recipe was imported from | Intake |

Mealie's `extras` field only holds strings, and a PATCH replaces it whole, so every update merges into the recipe's existing extras.

## Patterns for running unattended

- **Preview first.** Every recipe workflow has a `previewOnly` setting, on by default. A preview reads everything and reports what it would do, and saves and moves nothing. Importing a new version of a workflow resets its settings to the file's defaults, so preview is always the starting point.
- **Retry inside the same run.** A model answer that's cut off or unreadable is retried at once with the thinking mode switched. A recipe Mealie didn't send is loaded again more slowly, and a vision failure falls back to OCR. Only what still fails waits for the next night.
- **One request at a time.** n8n's request batching only staggers when requests *start*. It keeps sending even when Mealie slows down, so requests pile up. Saves, and both nightly workflows' recipe loads, go through a one-at-a-time loop instead, and the loads stop after 5 failures in a row so a stuck Mealie isn't flooded.
- **Saving safely.** Mealie rewrites the whole recipe on every save, so two overlapping saves can duplicate an ingredient list. Each save carries a unique mark in `extras`. If a save times out, the workflow waits 30 seconds, reads the recipe back, and only saves again if the mark isn't there.
- **Re-read before writing.** Each workflow loads a fresh copy of a recipe right before updating it, and changes only its own fields.
- **No stale data in loops.** Inside an n8n loop, a step that didn't run this time still returns its output from an *earlier* item. Every step that reads another step's output checks it belongs to the current file or recipe (by file ID or slug).
- **Plain-English reports.** Every run ends with a Final report: what was done, what was skipped and why, and what will be tried again.

## Decision log

1. **Mealie as the front end.** The family needed a normal recipe app, not a spreadsheet. Mealie gives search, tags, meal plans and a shopping list, and its API let everything else happen behind the scenes.
2. **Local AI only.** It keeps the family's recipes at home, costs nothing per run, and the hardware was already there. Ollama on an 8 GB GTX 1080 runs 8B-parameter models well enough for overnight work, where speed doesn't matter.
3. **Canadian Nutrient File for nutrition.** It's free, official, and matches Canadian ingredients and spellings. The AI only *chooses* a food from the database; the arithmetic is done in code, so the model can't make up numbers.
4. **Net carbs against a per-meal-type limit.** 45 g per meal and 15 g per snack, side or dessert matched my target, and keying it off the meal-type tag made the rating automatic.
5. **Nutrition frozen as a guide.** After rounds of fixes where every improvement broke a different recipe, the logic was frozen at "good enough to steer choices". A spot check against a published Diabetes Canada recipe (21 g of carbs) came out very close. The rule: I still read every recipe before cooking.
6. **Keep a recipe's own nutrition when it has some.** Published numbers beat estimates, but only until the ingredients are edited, so a changed recipe is recalculated.
7. **Fingerprints, not timestamps.** Mealie's "updated" time changes for reasons that don't affect nutrition, like adding a photo or a tag. Hashing just ingredients and servings means work happens only when the result could change.
8. **Vision model over OCR for scans.** OCR read "1½" as "1/2", which is a dangerous error when counting carbs. The vision model reads fractions and multi-column layouts correctly. It needed one page per request and a 16k context window so long pages weren't cut off, and OCR stays as the fallback.
9. **No AI-generated food photos.** They tend to look wrong. Real photos from the web, checked by a vision model, look right.
10. **Describe, then judge.** The first photo checks gave every photo 95% confidence, cookies on a meat dish included. Making the model name what it sees *before* asking whether it matches, and ranking recipe pages first, fixed it. The confidence score is no longer trusted to tell picks apart.
11. **Watermarks are fine.** It's a family app, so stock-photo sites are allowed. Collage sites are not.
12. **A tag as the "fix this" button.** **REPLACE-Photo** lets anyone fix a wrong photo from inside Mealie, with no need to open n8n.
13. **Scan photos skip the "does it match" check.** The check turned down a correct croissant photo because the filling didn't show. A food photo on a page that holds one recipe *is* that recipe's photo, so the remaining checks are only about a clean crop.
14. **Alerts outside n8n too.** n8n can't report that n8n is down, so each run checks in with Uptime Kuma, which alerts when a check-in is missing.
15. **Built from source files.** Each workflow is generated by a Python script from one JavaScript file per Code node. That keeps the code readable, diffable and testable outside n8n, and the same script always produces the same workflow.
16. **Fix the workflow, not the server.** When Mealie froze on two nights, the likely trigger was the server running short on memory, which is hard to prove after the fact and will happen again on a shared homelab box. Loading recipes one at a time makes a slow night a slower run instead of a frozen Mealie. A normal night's loading went from about 35 seconds to about 5 minutes, which doesn't matter at 3 am.

## Bugs found along the way

| What happened | Cause | Fix |
|---|---|---|
| 386 recipes "failed to load" on the first nightly run | Mealie overwhelmed by parallel requests | One request every 50 ms, plus a slower second try |
| A recipe's ingredient list written twice | Two overlapping saves after a timeout; Mealie rewrites the whole recipe | Save mark in `extras`, and a read-back before any retry |
| A two-recipe scan imported as one recipe | Scans skipped the AI planning step | Scans always go to the AI, and cookbook heading checks were added |
| "Crêpes" failed with "Recipe already exists" | An existing recipe was called "Crepes"; Mealie's slugs ignore accents | Accent-insensitive name comparison |
| Vision requests failed with "missing request body" | Stirling sometimes labels its page zip as a generic file, so no pages were found | Detect the zip by name as well as type, and report why when no pages are found |
| Photos of cookies, a donut and eggs on unrelated recipes | Vision check said yes to anything plausible | Describe-then-judge prompt, recipe pages ranked first, no photo reused |
| Photo searches wasted on unreadable images | Ollama can't open WebP | Ask sites for JPG/PNG, and skip WebP before the vision check |
| ~450 recipes silently missing from a photo run | Recipes failed to load, with nothing reported | A second, slower load try, and the report counts what still couldn't be read |
| A correct cookbook photo rejected | The "matches the recipe" question was too literal | Dropped for scan photos (decision 13) |
| Mealie down for 15 minutes at 3:00 on two nights, with 666 recipes "could not be loaded" | Mealie answered slowly (likely the server short on memory). The 50 ms pacing kept sending, all 15 of Mealie's database connections filled, and it locked up until the backlog cleared | Load one recipe at a time, and skip the rest after 5 failed loads in a row (decision 16), in nightly care and in Recipe photos, which loaded recipes the same way |

## Repository layout

```
workflows/            Ready-to-import n8n workflow files
  one-time/           Workflows used once to import an existing collection
src/<workflow>/       One .js file per Code node, gen.py to build the workflow, test*.js offline tests
src/add_alert.py      Adds the end-of-run alert step to the three recipe workflows
src/test-harness/     A tiny emulator for n8n Code nodes, used by the tests
docs/                 This document
```

### One-time workflows

- **recipe-import-from-drive.json:** imports a folder tree of Google Docs into Mealie, splitting multi-recipe Docs. Its "Choose recipes" and "List recipe jobs" nodes have empty `NEVER`, `CHECK_ONLY` and `SKIP_RECIPES` lists, where you can list Doc IDs to leave out.
- **unit-conversions.json:** adds metric/imperial conversions to every existing recipe.
- **recipe-nutrition.json:** the first nutrition pass across the whole collection. Nightly care now handles new and changed recipes.

### Building and testing

```bash
cd src/nightly-recipe-care
python3 gen.py      # writes nightly_recipe_care.json from the .js files
node test.js        # runs the Code nodes offline against sample recipes
node test_loading.js  # runs the recipe-loading loops against a fake Mealie: normal, flaky, stuck and down
                      # (src/recipe-photos has its own test_loading.js for the photo workflow's loops)
```

The tests feed sample inputs (recipes, model answers, search results, Mealie errors) through the real Code-node files with a small emulator. They cover the decision logic: what counts as new, how a recipe is rated, which photo wins, what gets reported as a problem. Talking to Mealie, Ollama and the other services is tested by running the workflow in preview mode.
