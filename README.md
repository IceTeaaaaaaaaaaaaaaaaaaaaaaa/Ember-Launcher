# Ember Launcher

One calm home for every Ember app, your games and your programs — in the same liquid-glass look as Ember Notes, Ember Music and Ember Design.

- **Ember apps**: see Ember Notes, Ember Music and Ember Design side by side; open them, install them, update them from their GitHub releases and read what's new.
- **Your library**: add programs, shortcuts, folders and links (or drop them on the window). Import everything from the Start menu and Desktop, or all your installed Steam games with their cover art.
- **Organize**: favorites, categories, hidden apps, grid or list, sorted by recent, most launched or play time.
- **Play time**: counts how long each app runs, with a Play time page and per-app stats and notes.
- **Quick launch**: `Ctrl K` inside, `Alt Shift Space` from anywhere; `Ctrl 1…9` starts a favorite. Recent apps live in the tray menu too.
- **MCP server** for Claude and other agents: list, launch and add apps (Settings → Integrations).
- Themes, accent colors and animated backgrounds shared with the other Ember apps; auto-updates from GitHub Releases.

## Develop

```
npm install
npm run dev          # live reload
npm test             # unit tests
npm run test:e2e     # builds, drives the app in a throwaway profile, saves screenshots in .e2e/shots
npm run sync-ui      # pull the latest shared look (styles, themes, backgrounds) from ../Ember-Music
npm run release      # bump the version, tag and push; GitHub Actions builds and publishes
```

Settings live in `%APPDATA%/Ember Launcher` (`config.json`, `library.json`).
