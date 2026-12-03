# Qada Tracker · Suivi Qada · متتبع القضاء

A private, beautiful app for making up missed (qada) prayers and Ramadan fasts. It is available in **English, French and Arabic**, and Arabic uses a full right-to-left layout.

It is built as an installable web app (PWA) and designed for iPhone first. The plan is to wrap it for the App Store and Google Play.

## Features

### Prayers
- Work out how many prayers you owe from years and months missed, counted in solar years (365 days, the cautious choice) or Islamic lunar years (354 days).
- **Women:** period days (once per lunar month, at your usual length) and postpartum (nifas) days are taken out, because those prayers are not made up.
- Optional Witr (Hanafi).
- **+ / −** buttons for each prayer, "I made up one full day", and undo.
- Daily goal, daily average, an estimated finish date and a 28-day history.

### Fasts
- Count Ramadans missed completely, at 29 or 30 days each.
- **Women:** Ramadans with **one or two periods** whose days were never made up.
- Other single days missed (illness, travel, pregnancy, nursing).
- "I made up a fast today", **+ / −** for earlier days, a weekly goal and a 12-week history.

### App
- A welcome screen with a language choice. The language is detected automatically from the phone.
- **Backup and restore** to a JSON file in Files or iCloud Drive, with a reminder after 30 days without a backup.
- **Works offline** through a service worker, and installs to the Home Screen with its own icon.
- Shows today's Hijri date (Umm al-Qura).
- In-app **How we calculate** and **Privacy** pages.
- A preview of **Pro**, which is coming soon.
- Light and dark mode.

## Project structure

```
index.html            App shell
styles.css            All styles (RTL-aware, light/dark)
i18n.js               Translations: en, fr, ar
app.js                App logic (no dependencies, no build step)
sw.js                 Offline cache (bump CACHE on each release)
manifest.webmanifest  PWA manifest
icons/                App icons (192, 512, maskable, Apple touch)
```

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Publish with GitHub Pages

1. Go to **Settings → Pages**.
2. Choose **Deploy from a branch**, then `main` and `/ (root)`.
3. The app is then at `https://<username>.github.io/<repo>/`.
4. On iPhone, open the link in Safari and tap **Share → Add to Home Screen**.

When you release changes, bump `CACHE` in `sw.js` so phones fetch the new files.

## Adding a language

Copy the `en` block in `i18n.js`, translate every value, and keep the `{placeholders}`. The `units` entries follow [Intl.PluralRules](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Intl/PluralRules) categories (`zero`, `one`, `two`, `few`, `many`, `other`). If the language is written right to left, add it to the `dir` check in `applyLang()` in `app.js`.

## Privacy

All data stays on the device in `localStorage`. There are no accounts, analytics or ads. The only outside request is for Google Fonts. Period information never leaves the phone.

## Roadmap to commercial release

- [x] Arabic, French and English, with right-to-left layout
- [x] Backup and restore
- [x] Offline support and app icon
- [x] Welcome screen, calculation method and privacy pages
- [ ] Have the calculation method reviewed by a qualified scholar, and credit them in the app
- [ ] Wrap with Capacitor for the iOS App Store and Google Play
- [ ] Pro, as a one-time in-app purchase: family profiles, reminders, widget, iCloud sync, themes
- [ ] App Store listing: screenshots in three languages, privacy labels ("Data Not Collected")

## A note on rulings

The calculations follow widely held positions, but situations differ. Please ask a qualified scholar about your own case.
