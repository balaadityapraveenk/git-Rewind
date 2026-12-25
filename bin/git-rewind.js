#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { getRepoRoot, loadCommits, exportMarkdownTimeline } from '../src/git.js';
import { startTUI } from '../src/tui.js';

function printHelp() {
  console.log(`
git-rewind — Interactive Git Time-Machine TUI

Usage:
  git-rewind [path] [options]

Options:
  -l, --limit <n>       Maximum number of commits to load (default: 200)
  -a, --author <name>   Filter commits by author name/email
  -e, --export <file>   Export commit timeline to a Markdown file
  -h, --help            Show this help message
  -v, --version         Show version

Controls (inside TUI):
  ← / → or h / l        Step backward / forward in history
  Space                 Play / Pause auto-replay
  + / -                 Speed up / slow down playback
  ↑ / ↓ or j / k        Scroll diff view
  g / G                 Jump to first / latest commit
  s                     Toggle Statistics & Contributors view
  /                     Search commits by message, author, or hash
  q                     Quit
`);
}

function parseArgs(argv) {
  const opts = {
    target: '',
    limit: 200,
    author: '',
    exportFile: '',
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '-v' || arg === '--version') {
      opts.version = true;
    } else if (arg === '-l' || arg === '--limit') {
      opts.limit = Number(argv[++i]) || 200;
    } else if (arg === '-a' || arg === '--author') {
      opts.author = argv[++i] || '';
    } else if (arg === '-e' || arg === '--export') {
      opts.exportFile = argv[++i] || '';
    } else if (!arg.startsWith('-')) {
      opts.target = arg;
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (opts.version) {
    console.log('git-rewind v1.0.0');
    process.exit(0);
  }

  const cwd = process.cwd();
  let repoRoot;
  try {
    repoRoot = getRepoRoot(cwd);
  } catch {
    console.error('Error: Not inside a git repository.');
    process.exit(1);
  }

  const targetPath = opts.target ? path.relative(repoRoot, path.resolve(cwd, opts.target)) : '';
  const label = targetPath || path.basename(repoRoot);

  const commits = loadCommits({
    cwd: repoRoot,
    targetPath,
    limit: opts.limit,
    author: opts.author,
  });

  if (opts.exportFile) {
    const md = exportMarkdownTimeline(commits, label);
    fs.writeFileSync(path.resolve(cwd, opts.exportFile), md, 'utf8');
    console.log(`Exported ${commits.length} commits to ${opts.exportFile}`);
    process.exit(0);
  }

  startTUI({
    commits,
    cwd: repoRoot,
    targetPath,
    label,
  });
}

main();
