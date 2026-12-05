# Security and privacy

OpenMacros stores nutrition records in browser-managed storage scoped to the site origin. The application has no account server. Treat a downloaded CSV, JSON file or SQLite database as personal data. Anyone with access to the browser profile or its exported files may be able to read them.

A pending scanner review, including the photo and edited amounts, stays in the current tab's session storage. Saving or discarding that review removes the draft. Nutrition exports only contain the small diary photo when the user chose to keep a thumbnail.

The provider key vault is separate from the nutrition database. Its default storage choice is the tab session. The persistent option uses local storage on the same origin. Choose **Forget settings** in Settings to remove stored credentials. Rotate a disclosed credential with the issuing provider.

External requests are initiated by the user for food lookup, the selected AI provider, or their configured WebDAV file. Dictation uses the browser’s speech service, which may process audio remotely. WebDAV receives authenticated ciphertext. Its login and the diary passphrase stay in memory and are excluded from exports. AI and Open Food Facts responses are limited to 2 MiB while streaming. The app validates AI results, imports, encrypted backup envelopes and restored scanner drafts before use. Meal estimates require review before a write. The production server delivers a content security policy and cross-origin isolation headers.

## Reporting an issue

Use the repository’s private vulnerability reporting channel when enabled. If it is unavailable, contact the repository owner privately through their published contact details. Describe the affected version, browser, impact and the smallest safe reproduction using synthetic data. Remove API keys, meal photos and personal diary exports before sharing an attachment.
