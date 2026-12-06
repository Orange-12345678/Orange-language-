# Orange Browser

A web browser in a web page, made with the Orange project: tabs, search, back and forward,
bookmarks and history, with **Orange Studio** (code in Orange and Python) built in.

| File | What it is |
| --- | --- |
| `index.html` | The browser layout: tabs, address bar, bookmarks bar |
| `style.css` | Orange's colors and design (light and dark) |
| `script.js` | Tabs, searching, navigation, bookmarks and history |
| `studio.html` | Orange Studio (open it in the browser as `orange://studio`) |
| `playground.html` | The Orange language on its own (`orange://playground`) |

## How it is published

GitHub Pages publishes this `docs/` folder (Settings > Pages > Deploy from a branch > `main` / `/docs`).
Don't edit these files by hand: change the source (`browser/`, `src/`, `studio/`, `playground/`),
run `npm run build`, and commit the new `docs/`.

## Good to know

- Everything runs in the visitor's browser. Bookmarks, history and open tabs are saved on their device.
- Many big websites (Google, YouTube, banks) refuse to be shown inside another page, so they stay
  blank inside Orange Browser; each page has an "open it in a new browser tab" link. Web searches
  open in a new tab for the same reason. Search inside Orange finds Orange keywords, lessons,
  bookmarks and history.
- Python in Orange Studio downloads from the Pyodide website the first time someone presses Run.
- Never put a private API key into these files: they are public.
