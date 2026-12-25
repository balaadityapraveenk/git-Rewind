# ⏪ git-rewind

**An interactive Git Time-Machine TUI.** Scrub through any repository or file's entire commit history like a video player — right in your terminal.

Zero dependencies. Instant startup. Works on macOS, Linux, and Windows.

---

## ✨ Features

- **Timeline Scrubber:** Visual progress bar (`[━━━━━━━━●───────]`) to scrub backward and forward through commits.
- **Auto-Replay Mode:** Press `Space` to play/pause your repo's evolution commit-by-commit, with adjustable speed (`+` / `-`).
- **Syntax-Colored Diffs:** Clean `+`/`-` diff viewer with smooth vertical scrolling.
- **Stats & Contributors Overlay:** Press `s` to view total churn, commit counts, and an ASCII bar chart of top contributors.
- **Instant Search:** Press `/` to jump to any commit by message, author, or hash.
- **Markdown Timeline Export:** Export any repo or file history to a clean Markdown table with `--export`.

---

## 🚀 Quick Start

```bash
# Run directly in any git repository
npx git-rewind

# Or install globally
npm install -g git-rewind
git-rewind
```

### Target a specific file or filter by author

```bash
git-rewind src/index.js
git-rewind --limit 500 --author "Alice"
git-rewind --export TIMELINE.md
```

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|---|---|
| `←` / `→` or `h` / `l` | Step backward / forward in history |
| `Space` | Play / Pause auto-replay |
| `+` / `-` | Speed up / slow down playback |
| `↑` / `↓` or `j` / `k` | Scroll diff view |
| `g` / `G` | Jump to first / latest commit |
| `s` | Toggle Statistics & Contributors view |
| `/` | Search commits by message, author, or hash |
| `q` | Quit |

---

## 🧪 Development

```bash
git clone https://github.com/your-username/git-rewind.git
cd git-rewind
npm test
```

## 📄 License

[MIT](./LICENSE)
