# Privacy Policy for Gmail Fast Links

**Last updated:** December 28, 2026

**Gmail Fast Links** is an independent browser extension for web Gmail (`https://mail.google.com/*`). It is not affiliated with, endorsed by, or sponsored by Google LLC.

## Data We Collect and Store

Gmail Fast Links does **not** operate external servers, analytics pipelines, advertising networks, or telemetry services.

The extension stores only the configuration data you explicitly create or manage:
- Saved link names/labels
- Gmail search queries
- Enabled/disabled toggle states
- Migration metadata needed to transition legacy link entries

## How Data Is Stored and Synced

Your saved Fast Links are stored using the browser's `chrome.storage.sync` API (keyed as `gfl_link_<id>`). If you are signed into a supported browser profile with sync enabled, the browser may sync those entries across your devices under your browser account's existing sync mechanism.

## What the Extension Does Not Access

- It does not read, index, export, or transmit the contents of your emails, attachments, contacts, or account credentials.
- It does not inject scripts or collect data on websites outside `https://mail.google.com/*`.
- It does not sell, rent, or share user data with third parties.

## Managing or Deleting Your Data

- **Edit or delete individual links:** Use the Edit or Delete controls directly inside the **Fast Links** sidebar section in Gmail.
- **Remove all extension data:** Uninstall **Gmail Fast Links** from your browser extensions page (`edge://extensions` or `chrome://extensions`), or clear extension storage in your browser profile settings.

## Open Source and Licensing

- **Gmail Fast Links** is free and open-source software (FOSS).
- Source code is available on GitHub at [JNavas2/Gmail-Fast-Links](https://github.com/JNavas2/Gmail-Fast-Links).
- Licensed under the **MIT License** (see the `LICENSE` file in the repository).

## Changes to This Policy

This policy may be updated if the extension's storage behavior or features change. Any updates will be reflected by the "Last updated" date above.

## Contact

For support or privacy questions regarding Gmail Fast Links, please open an **[Issue](https://github.com/JNavas2/Gmail-Fast-Links/issues)**.