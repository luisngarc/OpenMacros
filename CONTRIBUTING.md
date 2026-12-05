# Contributing to OpenMacros

Use Node.js 24. Install the locked dependencies with `npm ci` and start the app with `npm run dev`. For the production PWA and offline tests, build the app with `npm run build`.

The diary stores immutable nutrition snapshots. Preserve existing diary history when changing the food catalog, recipes or unit conversions. Keep SQLite operations in the worker and keep the provider vault outside the database. Network access should follow an explicit user action.

Add user-visible messages to the English source in `src/i18n/catalogs/en.ts` and the matching JSON catalogs in that directory. Keep named placeholders intact and translate complete phrases, including their word order. The localization tests check catalog keys, placeholders and offline switching. Test keyboard navigation and a 390 px viewport when changing a sheet. Before submitting a pull request, run the verification commands in the README and describe the flow you checked. Use synthetic meals, photos and keys in fixtures. [Development and verification](README.md#verification)

The product scope, design tokens, data contracts and backlog are documented in the project specifications. [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) · [Backlog](docs/BACKLOG.md)
