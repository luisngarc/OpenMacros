# OpenMacros

Scan a barcode, read a nutrition label, or log a meal in your own words. OpenMacros keeps your food diary in a local SQLite database you can export. The demo opens with a week of sample meals and works without an account.

[Watch the meal logger](docs/media/walkthrough.gif) · [Run the diary](#try-the-diary) · [See the mobile interface](docs/media/mobile-light.jpg)

![The OpenMacros food diary with its daily energy display, week selector and meal log](docs/media/desktop-light.jpg)

## Try the diary

With Git and Docker installed, run

```sh
git clone https://github.com/luisngarc/OpenMacros.git
cd OpenMacros
docker compose up --build -d
```

[Open the local demo](http://localhost:8080) and choose **Explore demo** for seven days of meals, recipes, water and weight. **Start empty** opens your own diary. Settings lets you remove the examples later. To serve on a different port, run `PORT=8081 docker compose up --build -d`.

On installations with the standalone Compose command, use `docker-compose up --build -d`.

For development, open the cloned directory with Node.js 24 and run

```sh
npm ci
npm run dev
```

The Vite server prints its local URL. Press **Ctrl+K** or **⌘K** to open the food logger. For an installable, offline build, run `npm run build && npm run preview` or use Docker. Open the production app once online to let the service worker cache the interface, fonts, scanner and database engine.

[Desktop, light](docs/media/desktop-light.jpg) · [Desktop, dark](docs/media/desktop-dark.jpg) · [Mobile, light](docs/media/mobile-light.jpg) · [Mobile, dark](docs/media/mobile-dark.jpg) · [Home, scanner, meal detail and progress](docs/media/console-screens.jpg) · [Portion scale](docs/media/portion-scale.jpg) · [Logging walkthrough](docs/media/walkthrough.gif)

## Daily use

- Home shows your logged-day streak, week, remaining calories, macro rings and recent meals. Swipe to the second page or select its dot to enter steps, walking and exercise calories, or water. In a recent meal, adjust servings or fix individual portions.
- The **+** key opens the meal camera on first use and remembers the last method. Pick its default in Settings or pin up to three usual meals beside the key. You can switch to barcode scanning or nutrition-label reading, choose a photo, or enter a meal manually. The viewfinder, meal cards and saved previews use the same warm, grainy 216-color palette. Image recognition receives the original colors. Save a thumbnail during review if you want it to appear in the diary.
- Expand **Meal diary** for the grouped ledger and its tools. Pick a date and a meal. Search your local catalog, log a recent portion, or create a food or recipe. Edit a diary row to change its weight. Saved diary entries keep the nutrition values from the time they were logged.
- In food search, enter `170 g yogurt + 40 g oats` to review and log several foods together. Save a bowl or scoop under **My measures** on the portion screen. **My usual meals** lets you save a combination or adjust a copy for a particular day.
- Use the **portion scale** to subtract a container's weight, adjust the food weight with the dial, or calculate a serving for a protein amount. Set the meal and confirm to log the net portion. The scale uses the total reading you enter, in grams or ounces.
- Expand **Meal breakdown** to compare each meal's share of energy or protein. Select a row to jump to that meal.
- Try **What if I have this for dinner?** to see how a meal changes the day's totals before logging it. Recipes can have a cooked batch weight. Portions draw from the current batch, and edits and deletions update its remaining weight.
- In **Foods**, share a recipe by QR or JSON. Opening a recipe shows the ingredients and existing catalog matches before import.
- Scan a package or enter its barcode. OpenMacros checks the local database first. For a new code, it requests the product from Open Food Facts and saves a local copy. For a missing label, choose **Read nutrition label** and check the values against the photo. The reader downloads the recognition data for the selected language on first use, then reuses it offline.
- Set energy and macro targets, add water, and track weight. Progress shows weight over 90 days, six months, one year or all recorded history. Nutrition averages cover 7, 30 or 90 days. The protein average uses days with recorded protein. Expand its summary to see contributions by meal.
- In **Settings → Data & backups**, CSV exports the diary, JSON backs up its relational data, and SQLite exports a database you can open directly with a SQLite viewer. Importing JSON shows the record counts before replacing the diary in one transaction. Clearing browser data also clears the local diary, so keep a backup you control.

Under **Settings → Language**, choose English, Spanish, Catalan, Czech, Danish, Dutch, French, German, Italian, Japanese, Polish, Portuguese, Romanian, Simplified Chinese, Swedish, Turkish or Ukrainian. The first visit follows the browser language. An installed offline shell includes all interface languages. Personal food names and diary entries keep the text you entered. Dictation depends on the languages supported by your browser.

## Privacy and optional AI

The React interface sends diary operations to a dedicated web worker. SQLite writes to the browser’s Origin Private File System. When this storage mode is unavailable, the worker persists the SQLite image in IndexedDB. Origin-wide coordination keeps concurrent tabs from overwriting one another. Each browser profile and site origin has its own diary.

The app serves its own fonts, images, JavaScript and WebAssembly. Browsing the diary needs only your OpenMacros origin. A remote food search or uncached barcode sends the product query to Open Food Facts. Enabling AI and submitting an estimate sends that meal directly to the configured endpoint.

In **Settings**, choose OpenAI, OpenRouter, Gemini, Anthropic, or local Ollama. A key can last for the tab session or be remembered by that browser. Browser storage is readable by scripts running on the same origin. Keys live outside SQLite and its exports. Provider usage is billed under the account you configure.

For Ollama, select an installed model and allow the origin that serves OpenMacros, for example:

```sh
OLLAMA_ORIGINS=http://localhost:8080 ollama serve
```

The model must support images to estimate a photo. Every provider result opens in an editable review sheet. Changes to grams recalculate the nutrients locally. A low-confidence ingredient can prompt a specific quantity check. Closing a review keeps its photo and edits in the current tab for the selected diary date. Continue or discard it when you return. Saving clears the draft. AI demo examples work offline and use the same review process.

## Host it yourself

Serve `dist/` on HTTPS or localhost. The repository includes headers for Netlify, Cloudflare Pages, Vercel and the included nginx image. Camera access, service workers and OPFS require a secure context. Serve both isolation headers on the HTML and assets:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

## Verification

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

The browser suite uses Chromium at 1440 × 900 and mobile WebKit at 390 × 844. It exercises persistence, offline reloads, barcode caching, provider mocks, editable estimates and backup restoration. [Browse the end-to-end tests](tests/e2e/)

## Credits and license

OpenMacros uses the MIT License. Product data provided by Open Food Facts is available under the Open Database License. Silkscreen and IBM Plex Mono are self-hosted under the SIL Open Font License. The pixel interface icons include Pixelarticons under the MIT license. [License](LICENSE) · [Open Food Facts data](https://world.openfoodfacts.org/data) · [Font notices](public/licenses/)


## Planning and progress

A four-step planner in Home and Settings calculates an initial adult energy target and editable macro goals. The camera sheet accepts food descriptions, browser dictation and shared photos on supported installations. Reviewing an AI estimate lets you correct ingredients in a sentence before saving. Swipe a recent meal right to repeat it or left to review deletion. Swipe the diary outside its cards and controls to change dates.

Foods → **In the fridge** shows the remaining weight and servings of your current cooked batches. Logging a serving deducts its weight. The confirmation offers **Undo**. Choose a food or recipe icon in its editor to keep it recognizable after a rename. The monthly meal calendar in Progress opens a diary day by its food icon. The streak appears in Progress and can also be enabled on Home.

Progress shows the Monday–Sunday calorie balance, optional training and rest adjustments, and a weekly PNG ticket. Its local expenditure estimate compares average logged intake with the change between two seven-day averages of measured weight. It needs 18 logged days in the previous 21 complete days and at least three weigh-ins in each end window. A weekly adjustment is optional and capped at 100 kcal/day. The weight-to-energy conversion is a rough short-term approximation. Water changes and incomplete food logs affect the estimate. The initial calculator uses the [Mifflin–St Jeor equation](https://pubmed.ncbi.nlm.nih.gov/2305711/).

![The Phosphor 84 diary, Coral Editorial plan review, training budget and weekly ticket](docs/media/planning-and-themes.jpg)

## Encrypted device sync

In **Settings → Data & backups**, enter the URL of a WebDAV **file**, an encryption passphrase of at least 12 characters, and any WebDAV credentials. Use the same file and passphrase on both devices. Click **Sync now** after editing on each device. The client encrypts the database export with AES-256-GCM and a fresh random IV, deriving the key with PBKDF2-SHA-256 (600,000 iterations) and a fresh salt. Credentials and the passphrase are held in memory. Keep the passphrase separately. The server cannot recover it.

The file's parent collection must exist. Use HTTPS (HTTP is supported on localhost), strong ETags, conditional PUT with If-Match/If-None-Match and, for another origin, CORS allowing GET/PUT, Authorization, Content-Type and conditional headers and exposing ETag. Competing edits prompt a choice of snapshot. Export a JSON copy before choosing if you want to keep both. Ordinary diary use makes no WebDAV requests. Hosts can restrict the HTTPS connect-src directive to their chosen WebDAV server and enabled providers. Browser dictation may use the browser vendor's recognition service. Installed share targets and icon shortcuts depend on OS support.
