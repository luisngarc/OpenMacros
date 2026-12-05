<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cover-dark.jpg">
  <img src="docs/media/cover-light.jpg" alt="OpenMacros food diary and meal scanner on two handheld screens" width="100%">
</picture>

# OpenMacros

Scan the barcode on a yogurt, weigh your usual bowl or photograph a nutrition label. OpenMacros records the meal and its macros in a SQLite diary on your device. You can export the whole database and open it yourself.

**[Watch the walkthrough](docs/media/walkthrough.gif) · [Run with Docker](#run-with-docker) · [Read the guide](docs/GUIDE.md) · [Español](README.es.md)**

[![Build and tests](https://github.com/luisngarc/OpenMacros/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/luisngarc/OpenMacros/actions/workflows/ci.yml) [![License: AGPL v3 or later](https://img.shields.io/badge/license-AGPL%20v3%2B-426743)](LICENSE)

## A first meal

1. Choose **Explore demo** for seven days of sample meals, recipes, water and weight.
2. Open the food logger and enter `170 g yogurt + 40 g oats`. Review the foods and portions before saving.
3. Open **Settings → Data & backups** to export the diary as CSV, JSON or SQLite.

![Four OpenMacros screens showing the diary, meal camera, editable portions and progress](docs/media/console-screens.jpg)

## From a package to your diary

| What you have | What OpenMacros does |
| --- | --- |
| A barcode or a label | Checks your saved foods first. Looks up new barcodes in Open Food Facts or reads a label with on-device OCR. |
| A kitchen scale | Subtracts the bowl weight and saves a serving in grams or ounces. Save your usual scoop or bowl for next time. |
| A batch of home cooking | Records the cooked weight and deducts each portion from the amount left in the fridge. |
| Two devices | Optionally syncs an encrypted diary to your own WebDAV file. The passphrase stays on the device. |

**Privacy.** Your diary works without an account. Online food searches send the product query to Open Food Facts. OCR downloads its language data on first use. AI estimates send the meal to a provider only when you choose one and submit it. Every estimate is editable before saving.

## Run with Docker

```sh
git clone https://github.com/luisngarc/OpenMacros.git
cd OpenMacros
docker compose up --build -d
```

Open [localhost:8080](http://localhost:8080). Set `PORT` to use another port. For a hosted copy, deploy the repository with its included isolation and security headers. [Deploy to your Vercel account](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fluisngarc%2FOpenMacros)

## Documentation

| I want to… | Read |
| --- | --- |
| Log food, water or activity | [Daily use](docs/GUIDE.md#daily-use) |
| Configure a local or cloud model | [Optional AI](docs/GUIDE.md#privacy-and-optional-ai) |
| Sync two devices | [Encrypted device sync](docs/GUIDE.md#encrypted-device-sync) |
| Understand storage and data formats | [Architecture](docs/ARCHITECTURE.md) |
| Work on the app | [Contributing](CONTRIBUTING.md) |
| Report a security issue privately | [Security policy](SECURITY.md) |

## License

OpenMacros is available under the **GNU Affero General Public License, version 3 or later**. If you run a modified version for others over a network, offer those users the corresponding source. Food data from Open Food Facts is licensed under the ODbL. See the bundled [font and icon notices](public/licenses/). [License](LICENSE) · [Additional permission and notices](NOTICE.md)
