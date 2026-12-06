# Focus Forge

A Pomodoro timer that looks as good as it works. 25 minutes of focus, 5 minutes of rest,
a long break after every fourth session — with a living, animated interface that changes
colour with each phase, in ten complete visual themes, and endless lyric-free soundscapes.

**Open online:** https://nono784.github.io/focus-forge/ — nothing to install, works in
Chrome, Edge, Firefox and Safari, and can be installed as an app from the address bar.

---

## Run it (no install)

Double-click **`index.html`**.

That is the whole app. It runs offline, remembers your settings and today's stats, and
needs no server. Chrome, Edge, Firefox and Safari all work.

---

## Install it like a real desktop app (recommended)

This gives you a proper app window, a Start-menu entry and a desktop icon.

1. Double-click **`start.bat`**. A small local server starts and the app opens in your
   default browser. (Keep that black window open while you use the installed app.)
2. Install it:
   - **Edge:** click the **App available** icon in the address bar, or `⋯` → *Apps* →
     *Install this site as an app*.
   - **Chrome:** click the **install** icon in the address bar, or `⋮` →
     *Cast, save and share* → *Install page as app*.
3. Name it **Focus Forge** → **Install**.
4. Launch it from the Start menu or desktop from now on.

After the first successful launch the app is cached by a service worker, so it keeps
opening even when the local server is not running.

> Optional: run **`Create desktop shortcut.bat`** to put a shortcut on your Desktop that
> starts the local server and opens the app.

---

## Use it

- **Start / pause** — the big button, or `Space`
- **Reset** — `R`
- **Skip to next phase** — `S`
- **Focus mode** (hides everything but the timer) — `F`, exit with `Esc`
- **Mini timer** (a tiny always-on-top window, like Meet's minimised call; Chrome / Edge) — `P`
- **Soundscapes** — `M`, or the note button in the top bar
- **Settings** — gear icon: focus / short break / long break lengths, sessions before a
  long break, auto-start behaviour, chime, desktop notifications.
- **Themes** — ten complete looks in Settings, each with its own colours, type, ring style
  and background motion. The choice is remembered.

The four dots under the timer are your cycle: each filled dot is a completed focus session.
After the fourth, the long break begins.

### The ten themes

| Theme | Character |
| --- | --- |
| **Ember** | Warm charcoal, tomato and gold, soft glass |
| **Aurora** | Polar-night glass with pastel light and drifting orbs |
| **Neon Grid** | Cyberpunk terminal: magenta/cyan, grid, clipped geometry |
| **Terminal** | Green phosphor CRT, scanlines, monospace, blinking cursor |
| **Paper** | Light editorial serif: ink on cream, grain, hairline ring |
| **Sakura** | Blush and petals, quiet light, falling blossom |
| **Sunset** | Retro horizon, thick warm ring, embers rising |
| **Deep Space** | Starfield, orbit ring, interstellar indigo |
| **Monochrome** | Gallery minimal: hairline white ring on black |
| **Citrus** | Acid lime, chunky controls, diagonal energy |

### Soundscapes

Eleven generative tracks, synthesised live in the browser with the Web Audio API. Nothing
is streamed, downloaded or repeated: pads, arpeggios, rain and waves are built note by note,
so they can play for an entire session without a seam. No lyrics, ever.

| Category | Tracks |
| --- | --- |
| **Focus** | Alpha Flow (10 Hz binaural), Deep Work (40 Hz), Brown Noise, Library Rain |
| **Relax** | Theta Drift (6 Hz binaural), Ocean Breath, Forest Air |
| **Motivation** | Momentum, Sunrise |
| **Night** | Delta Sleep (3 Hz binaural), Candlelight |

Pick a track, set the volume, and it fades out when you pause it. The chime gently ducks
the music, then brings it back. The **headphones** badge marks binaural tracks — the beat
comes from a different frequency in each ear, so speakers cancel it out.

Your settings and today's stats are stored in the browser (`localStorage`) — nothing leaves
your computer, no account, no network calls.

---

## Files

| File | What it is |
| --- | --- |
| `index.html` | The app shell |
| `styles.css` | Layout, core styling and animations |
| `themes.css` | The ten theme skins |
| `app.js` | Timer logic, soundscapes, confetti, settings, persistence |
| `manifest.webmanifest` | Makes it installable as a desktop app |
| `sw.js` | Service worker — offline support |
| `server.js` | Tiny local static server (Node fallback) |
| `start.bat` | Starts the server and opens the app |
| `icons/` | App icons |

---

## Uninstall

Remove the installed app from your browser's app list (Edge: `edge://apps`, Chrome:
`chrome://apps`), then delete this folder.
