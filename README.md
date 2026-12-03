# Qada Tracker

A small mobile web app for keeping track of missed (qada) prayers and Ramadan fasts as you make them up. It is built for iPhone and works in any modern browser.

## Features

### Prayers
- Work out how many prayers you owe from the years and months you missed, counted in solar years (365 days, the cautious choice) or Islamic lunar years (354 days).
- Choose male or female. For women, the period and postpartum (nifas) days are taken out, because prayers missed during them are not made up.
- Optional Witr, for the Hanafi school.
- Separate **+** and **−** buttons for Fajr, Dhuhr, Asr, Maghrib, Isha (and Witr).
- An "I made up one full day" button, plus undo.
- A daily goal, your daily average, an estimated finish date and a 28-day history.

### Fasts
- Count Ramadans missed completely, at 29 or 30 days each.
- For women, count the Ramadans with one period or with **two periods** where the period days were never made up.
- Add other single days missed (illness, travel, pregnancy, nursing).
- An "I made up a fast today" button, **+ / −** buttons for earlier days, a weekly goal and a 12-week history.

### Both trackers
- A mihrab arch that fills with gold as you go.
- Light and dark mode.
- You can change the totals owed later, and each tracker can be started over on its own.

## Using it on iPhone

1. Host `index.html` anywhere static, such as GitHub Pages (see below).
2. Open the page in **Safari**.
3. Tap **Share → Add to Home Screen**.

## Hosting with GitHub Pages

1. Open the repository on GitHub and go to **Settings → Pages**.
2. Under **Source**, choose **Deploy from a branch**, then pick `main` and `/ (root)`.
3. After a minute your app is at `https://<your-username>.github.io/<repo-name>/`.

## Where your data is kept

Progress is saved in the browser's `localStorage` on your device. Nothing is sent anywhere. If you clear Safari's website data, your progress is lost, so take note of your numbers now and then. The totals can be typed back in under **Adjust totals owed**.

When the same page is opened as a Claude artifact, it also syncs privately to your Claude account.

## Tech

The whole app is one `index.html` file: plain HTML, CSS and JavaScript with no build step and no dependencies. The only outside request is for the Google Fonts Reem Kufi and Noto Sans.

## A note on rulings

The calculations follow common positions, but situations differ. Please ask a trusted local scholar about your own case.

May Allah accept your prayers and fasts.
