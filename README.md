## Project Name
Mealie Recipe Intake & Nutrition Processing

## Project Description
When I was diagnosed with diabetes, the advice was simple to say and hard to live with: watch your carbs. My target is about 45 g of net carbs per meal and 15 g for a snack, side or dessert. But our family's recipes were scattered across hundreds of Google Docs, saved web pages and cookbook scans, and none of them said how many carbs were in a serving. Working that out by hand for every meal meant looking up every ingredient, converting cups to grams and dividing by servings. It turned figuring out what "better" even looks like into a chore, and a chore is exactly the kind of thing that stops happening after a few weeks.

So I built a system that does that work overnight, so my family and I can just pick a recipe and cook. It sits on top of [Mealie](https://mealie.io), a self-hosted recipe manager, and uses a set of [n8n](https://n8n.io) workflows running on my homelab. Every night it:

- imports any new recipe files dropped into a Google Drive folder (Docs, PDFs, scans, photos, Word files)
- works out nutrition per serving for every new or changed recipe, with net carbs and a **Diabetic-friendly** tag when a recipe fits my target
- adds metric and imperial conversions, tags, and an estimated serving count when the recipe doesn't give one
- finds a photo for every recipe that doesn't have one, or cuts the photo out of a cookbook scan
- tells me in Discord if anything goes wrong

Everything runs locally on one homelab server, using AI models running on its own graphics card through [Ollama](https://ollama.com). The only things that leave the house are ingredient lookups to Health Canada's [Canadian Nutrient File](https://food-nutrition.canada.ca/cnf-fce/) and image searches through my own [SearXNG](https://docs.searxng.org) instance.

The nutrition numbers are estimates and a guide, not medical advice. I still read every recipe before I cook it.

**How this was built:** I built this with Claude as a coding partner. I set the goals and the rules, like the carb targets, no AI-generated food photos, and every workflow running in a safe preview mode first. I made the design calls, tested every version against our real recipe collection, and tracked down the bugs: doubled ingredients, a photo of cookies on a meat recipe, 450 recipes that silently failed to load. I also decided when something was good enough. Claude wrote most of the code. For the architecture, the full decision log and the lessons learned, see [TECHNICAL_DESIGN.md](docs/TECHNICAL_DESIGN.md).

## Technologies
- [Mealie](https://mealie.io) (v3), self-hosted recipe manager ([GitHub](https://github.com/mealie-recipes/mealie))
- [n8n](https://n8n.io) (2.x), workflow automation ([GitHub](https://github.com/n8n-io/n8n))
- [Ollama](https://ollama.com), running local AI models ([GitHub](https://github.com/ollama/ollama)):
  - [`qwen3:8b`](https://ollama.com/library/qwen3) for reading recipes, tagging and matching ingredients
  - [`qwen3-vl:8b-instruct`](https://ollama.com/library/qwen3-vl) for reading scans and checking photos
- [Canadian Nutrient File](https://food-nutrition.canada.ca/cnf-fce/) API (Health Canada)
- [Stirling PDF](https://www.stirlingpdf.com) (PDF to text, OCR, PDF to images) ([GitHub](https://github.com/Stirling-Tools/Stirling-PDF))
- [SearXNG](https://docs.searxng.org) (private image search) ([GitHub](https://github.com/searxng/searxng))
- [GraphicsMagick](http://www.graphicsmagick.org), through n8n's [Edit Image](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.editimage/) node
- [Google Drive API](https://developers.google.com/drive/api) (service account)
- [Uptime Kuma](https://github.com/louislam/uptime-kuma)
- [Discord webhooks](https://discord.com/developers/docs/resources/webhook)
- [Docker](https://www.docker.com) / [Portainer](https://www.portainer.io)
- [JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript) (n8n Code nodes)
- [Python](https://www.python.org) (build scripts that generate the workflow files)
- [Node.js](https://nodejs.org) (offline tests)

The whole thing runs on a single homelab box with an 8 GB GTX 1080 and 16 GB of RAM.

## How to Run
**Requirements:** a server running Docker with [Mealie](https://docs.mealie.io), [n8n](https://docs.n8n.io), [Ollama](https://ollama.com), [Stirling PDF](https://www.stirlingpdf.com) and [SearXNG](https://docs.searxng.org). For alerts you also need [Uptime Kuma](https://github.com/louislam/uptime-kuma) and a Discord channel. A GPU with about 8 GB of memory is enough for the AI models, though slower is fine too.

1. **Pull the AI models:** `docker exec -it ollama ollama pull qwen3:8b` and `docker exec -it ollama ollama pull qwen3-vl:8b-instruct`.
2. **Let SearXNG answer n8n:** in SearXNG's `settings.yml`, under `search:`, add `formats:` with `- html` and `- json`, then restart it.
3. **Set up Mealie:**
   - Create an API token (your profile, then **API Tokens**).
   - Create these tags: **Diabetic-friendly**, **Servings Estimated**, **Needs Review**, **Photo: Online**, **Photo: Ours**, **Photo: Scan** and **REPLACE-Photo**.
   - Create meal-type tags such as Breakfast, Lunch, Dinner, Side Dish, Dessert and Appetizer/Snack. The carb limit depends on them: 45 g for a meal, 15 g for everything else.
4. **Set up Google Drive:**
   - Create a Google Cloud service account and a key for it.
   - Make two folders, an **Inbox** for new recipe files and an **Imported** folder for files once they're done.
   - Share both folders with the service account's email address.
5. **Fill in your own details:** the workflow files in [`workflows/`](workflows) use placeholders. In each file, find and replace:
   - `your-server` with your server's address
   - `YOUR_INBOX_FOLDER_ID` and `YOUR_IMPORTED_FOLDER_ID` with your two Drive folder IDs
6. **Import the workflows into n8n:** create a new workflow for each file and paste or import it. Then pick your credentials on the nodes that ask for them:
   - an n8n **Header Auth** credential for Mealie (`Authorization: Bearer <your token>`)
   - your Google service account credential on the Drive nodes
7. **Try each workflow in preview mode:** the three recipe workflows ship with **previewOnly** turned on in their **Settings** node. Click **Execute workflow** and read the **Final report** to see what it *would* do. When you're happy, untick **previewOnly** and click **Publish**.
8. **Set up alerts:**
   - Import `recipe-system-alerts.json`.
   - In its **Alert settings**, paste your Discord webhook link and one Uptime Kuma **Push** monitor link per workflow (heartbeat interval 26 hours). Then **Publish** it.
   - In each of the other three workflows, open the workflow's settings and set **Error Workflow** to it.
9. **Bringing in an existing collection (optional):** the workflows in [`workflows/one-time/`](workflows/one-time) are the ones I used once to import our Google Docs collection, add unit conversions and run the first nutrition pass across every recipe.

**Working on the code:** each workflow's code lives in [`src/`](src) as plain JavaScript, one file per Code node. A Python script in each folder builds the workflow file, and offline tests run the code with a small n8n emulator. To rebuild, run `cd src/recipe-photos && python3 gen.py`; to test, run `node test.js`.

## Features
**Drive Inbox intake** (2:00 every night)
- Reads Google Docs, PDFs of saved web pages, cookbook scans, phone photos and Word files dropped into a Drive folder
- Reads scans with a vision model, page by page, which handles fractions like "1½" far better than OCR. OCR is the automatic fallback.
- Splits files that hold several recipes into separate recipes and links them to each other
- Tags anything read from a scan **Needs Review**, so a person checks the amounts
- Takes the main photo from a saved web page, or cuts the food photo out of a cookbook scan
- Moves each file to the Imported folder when it's done; if anything fails, removes what it made and tries again the next night

**Nightly recipe care** (3:00)
- Spots new and changed recipes, however they got into Mealie (the Inbox, a URL import, or typed in by hand)
- Calculates nutrition per serving from the Canadian Nutrient File, or keeps the recipe's own published numbers when it has them
- Rates each recipe against the carb target for its meal type, and adds or removes the **Diabetic-friendly** tag to match
- Adds metric/imperial conversions beside each ingredient, like "2 cups flour (≈ 250 g)"
- Adds tags and estimates servings when a recipe doesn't state them, with an "Added automatically" note saying what it guessed

**Recipe photos** (4:30)
- Searches for a photo for every recipe without one, newest first, up to a set number a night
- Tries photos from recipe pages for the same dish before generic stock photos
- Has a vision model name the food it sees *before* judging whether it matches the recipe, and never uses the same photo twice
- Tag any recipe **REPLACE-Photo** and the next night swaps its photo for a better one
- Never generates AI images; every photo is a real one, with a note saying where it came from

**Recipe system alerts**
- Posts to Discord when a run crashes, or finishes with something that needs attention
- Each finished run checks in with Uptime Kuma, so a run that never happens (n8n down, a schedule switched off) gets noticed too
- If Discord or Kuma can't be reached, as during my router's weekly reboot, it waits 5 minutes and tries again

**Built to run unattended**
- Every recipe workflow ships in preview mode: it shows what it would do and saves nothing until you turn it on
- Retries happen inside the same run (a slower second try, or a different AI mode) instead of failing outright
- Every recipe is re-read from Mealie just before it's saved, so one workflow never overwrites another's changes
- Each run ends with a plain-English Final report of what it did, what it skipped and why

## The Journey
This started as "get our recipes into one place" and grew one problem at a time. Each stage shaped the next.

**Getting the recipes in.** Our collection was about 615 recipes across Google Docs, with plenty of "5 Ways" Docs holding several versions of one recipe, plus near-duplicates from over the years. The first workflow used a local AI model to work out where each recipe started and ended, and turned each one into a structured Mealie recipe. When the model's answer got cut off or came back garbled, the same run tried again in a different mode. That "fall back inside the same run" idea became the rule for everything after.

**Nutrition, and knowing when to stop.** Matching "2 cups flour" to the right food in Health Canada's nutrient database, converting to grams and dividing by servings is easy to describe and full of edge cases. I tested the estimates against recipes with published nutrition. A Diabetes Canada bran muffin recipe came out very close to its printed 21 g of carbs. But every fix to one recipe seemed to break another, and we hit the point of diminishing returns. So I froze the nutrition logic as a *guide*: good enough to steer meal choices, with me reading each recipe before cooking. That decision kept the project moving.

**From a one-time job to a living system.** Recipes keep arriving, so the nightly care workflow fingerprints each recipe's ingredients and servings and only works on recipes that are new or changed. Running it against the real collection showed how fragile "fire everything at once" is. Hundreds of recipes failed to load because Mealie was overwhelmed. Overlapping saves wrote one recipe's ingredient list twice. The fixes were unglamorous: one request at a time, a slower second try, and checking whether a save actually landed before retrying it.

**Scans that read "1½" as "1/2".** Cookbook scans went through OCR at first, which quietly got fractions wrong. Wrong numbers are worse than no numbers when you're counting carbs, so scans now go to a vision model that reads each page image directly. It needed a bigger context window so long pages weren't cut off partway, and OCR stays as the fallback.

**Photos, without AI-generated food.** I didn't want AI-generated food photos; most I've seen look wrong. So the photo workflow searches the web through SearXNG and has a vision model check each candidate. The first real run looked fine until I spotted brown cookies on Mushroom-Sauced Patties and a donut on an Oreo cake. The model had rated every photo 95% confident, so its score meant nothing. The fix was to try recipe pages for the same dish first, and to make the model say what it actually sees before asking whether it matches. For the rare wrong pick that's left, a **REPLACE-Photo** tag in Mealie lets me fix it without opening n8n.

**Cutting photos out of cookbook scans.** The vision model can also point to where something is on a page, as a box on a 0–1000 scale. The intake now asks it where the food photo is, crops it out with GraphicsMagick, and has the model check the crop. Early on, the check turned down a perfect croissant photo because it couldn't see the ham inside. Since the page holds only that one recipe, the match question was dropped for scans.

**Not having to check on it.** The last piece made it something I don't have to think about. Crashes and problems go to my Discord homelab channel, and Uptime Kuma notices if a night's run never happens at all. Mealie itself is watched by Kuma too.

**When the server runs short on memory.** In December, Kuma posted to Discord at 3 am: Mealie was down, and nightly care couldn't load 666 recipes. Mealie's own log showed it hadn't crashed. It had jammed. On a night when the homelab box was likely short on memory, Mealie answered slowly, but the workflow kept sending a request every 50 ms without waiting, and the pile-up used every database connection Mealie had. The server is what it is, so the fix went into the workflows: nightly care and the photo workflow now load one recipe at a time, and stop asking after five failures in a row.

## Author
Patrick Grace — [patrickmgrace.com](https://www.patrickmgrace.com/) — GitHub: [StandardGrace](https://github.com/StandardGrace)

## Where it's headed
The system is finished and runs every night on its own. From here it's maintenance and small improvements as new kinds of recipes turn up.
