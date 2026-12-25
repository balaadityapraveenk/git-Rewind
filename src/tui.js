import { getCommitDiff, computeStats } from './git.js';

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bgBlue: '\x1b[44m',
  altScreenOn: '\x1b[?1049h',
  altScreenOff: '\x1b[?1049l',
  hideCursor: '\x1b[?25l',
  showCursor: '\x1b[?25h',
  clear: '\x1b[2J\x1b[H',
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function truncate(str, maxLen) {
  if (maxLen <= 0) return '';
  if (str.length <= maxLen) return str;
  if (maxLen <= 3) return str.slice(0, maxLen);
  return str.slice(0, maxLen - 1) + '…';
}

function colorizeDiffLine(line, width) {
  const clipped = truncate(line, width);
  if (clipped.startsWith('diff --git') || clipped.startsWith('index ')) {
    return `${ANSI.bold}${ANSI.yellow}${clipped}${ANSI.reset}`;
  }
  if (clipped.startsWith('+++') || clipped.startsWith('---')) {
    return `${ANSI.bold}${clipped}${ANSI.reset}`;
  }
  if (clipped.startsWith('@@')) {
    return `${ANSI.cyan}${clipped}${ANSI.reset}`;
  }
  if (clipped.startsWith('+')) {
    return `${ANSI.green}${clipped}${ANSI.reset}`;
  }
  if (clipped.startsWith('-')) {
    return `${ANSI.red}${clipped}${ANSI.reset}`;
  }
  return clipped;
}

/**
 * Launch the interactive git-rewind TUI.
 * @param {object} options
 * @param {Array<object>} options.commits
 * @param {string} options.cwd
 * @param {string} options.targetPath
 * @param {string} options.label
 */
export function startTUI({ commits, cwd, targetPath, label }) {
  if (!commits.length) {
    console.log('No commits found for the given target.');
    return;
  }

  let index = commits.length - 1; // Start at latest commit
  let scrollOffset = 0;
  let playing = false;
  let speedMs = 1200;
  let showStats = false;
  let searchMode = false;
  let searchQuery = '';
  let statusNotice = '';
  let playTimer = null;

  const diffCache = new Map();
  const stats = computeStats(commits);

  function getCachedDiff(hash) {
    if (!diffCache.has(hash)) {
      try {
        diffCache.set(hash, getCommitDiff(hash, { cwd, targetPath }));
      } catch (err) {
        diffCache.set(hash, `Error loading diff: ${err.message}`);
      }
    }
    return diffCache.get(hash);
  }

  function stopPlayback() {
    playing = false;
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
    }
  }

  function startPlayback() {
    stopPlayback();
    playing = true;
    playTimer = setInterval(() => {
      if (index < commits.length - 1) {
        index += 1;
        scrollOffset = 0;
        render();
      } else {
        stopPlayback();
        statusNotice = 'Reached latest commit.';
        render();
      }
    }, speedMs);
  }

  function renderStatsOverlay(width, height) {
    const lines = [
      `${ANSI.bold}${ANSI.cyan}Repository / File Statistics${ANSI.reset}`,
      `${ANSI.dim}${'─'.repeat(Math.min(60, width - 4))}${ANSI.reset}`,
      `Total Commits:    ${ANSI.bold}${stats.totalCommits}${ANSI.reset}`,
      `Total Insertions: ${ANSI.green}+${stats.totalInsertions}${ANSI.reset}`,
      `Total Deletions:  ${ANSI.red}-${stats.totalDeletions}${ANSI.reset}`,
      `First Commit:     ${stats.firstDate ? stats.firstDate.slice(0, 10) : 'N/A'}`,
      `Latest Commit:    ${stats.lastDate ? stats.lastDate.slice(0, 10) : 'N/A'}`,
      '',
      `${ANSI.bold}Top Contributors:${ANSI.reset}`,
    ];

    const maxCommits = stats.topAuthors[0]?.commits || 1;
    const barMax = Math.max(10, Math.min(28, width - 40));

    for (const author of stats.topAuthors.slice(0, 10)) {
      const barLen = Math.max(1, Math.round((author.commits / maxCommits) * barMax));
      const bar = `${ANSI.cyan}${'█'.repeat(barLen)}${ANSI.reset}`;
      const name = truncate(author.name, 20).padEnd(20, ' ');
      lines.push(`  ${name} ${bar} ${author.commits} (${ANSI.green}+${author.insertions}${ANSI.reset}/${ANSI.red}-${author.deletions}${ANSI.reset})`);
    }

    lines.push('');
    lines.push(`${ANSI.dim}Press 's' to return to diff view.${ANSI.reset}`);
    return lines.slice(0, height);
  }

  function render() {
    const width = process.stdout.columns || 80;
    const height = process.stdout.rows || 24;
    const commit = commits[index];

    const playBadge = playing
      ? `${ANSI.green}${ANSI.bold}▶ PLAYING${ANSI.reset}`
      : `${ANSI.yellow}⏸ PAUSED${ANSI.reset}`;
    const speedLabel = `${(1200 / speedMs).toFixed(1)}x`;
    const counter = `[${index + 1}/${commits.length}]`;

    // 1. Top bar
    const titleLeft = `${ANSI.bold}${ANSI.cyan}git-rewind${ANSI.reset} ${ANSI.dim}•${ANSI.reset} ${truncate(label, Math.max(10, width - 42))}`;
    const titleRight = `${playBadge} ${ANSI.dim}${speedLabel}${ANSI.reset} ${ANSI.bold}${counter}${ANSI.reset}`;

    // 2. Timeline scrubber
    const barWidth = Math.max(10, width - 34);
    const ratio = commits.length > 1 ? index / (commits.length - 1) : 1;
    const knobPos = clamp(Math.round(ratio * (barWidth - 1)), 0, barWidth - 1);
    const filled = '━'.repeat(knobPos);
    const remaining = '─'.repeat(Math.max(0, barWidth - 1 - knobPos));
    const scrubber = `${ANSI.cyan}[${filled}${ANSI.bold}${ANSI.white}●${ANSI.reset}${ANSI.dim}${remaining}${ANSI.cyan}]${ANSI.reset} ${ANSI.dim}${commit.date.slice(0, 10)} (${commit.relativeDate})${ANSI.reset}`;

    // 3. Commit header
    const commitMeta = `${ANSI.yellow}${commit.shortHash}${ANSI.reset} ${ANSI.dim}by${ANSI.reset} ${ANSI.bold}${commit.author}${ANSI.reset} ${ANSI.dim}(${commit.filesChanged} files, ${ANSI.green}+${commit.insertions}${ANSI.reset}${ANSI.dim}/${ANSI.red}-${commit.deletions}${ANSI.reset}${ANSI.dim})${ANSI.reset}`;
    const commitMsg = `${ANSI.bold}${truncate(commit.subject, width - 2)}${ANSI.reset}`;

    const headerLines = [
      `${titleLeft}   ${titleRight}`,
      scrubber,
      `${ANSI.dim}${'─'.repeat(width)}${ANSI.reset}`,
      commitMeta,
      commitMsg,
      `${ANSI.dim}${'─'.repeat(width)}${ANSI.reset}`,
    ];

    const footerLines = [];
    if (searchMode) {
      footerLines.push(`${ANSI.bgBlue}${ANSI.white} Search: ${searchQuery}█ ${ANSI.reset} ${ANSI.dim}(Enter to jump, Esc to cancel)${ANSI.reset}`);
    } else if (statusNotice) {
      footerLines.push(`${ANSI.yellow}${truncate(statusNotice, width)}${ANSI.reset}`);
    } else {
      footerLines.push(
        `${ANSI.dim}←/→${ANSI.reset} Step  ${ANSI.dim}Space${ANSI.reset} Play/Pause  ${ANSI.dim}+/-${ANSI.reset} Speed  ${ANSI.dim}↑/↓${ANSI.reset} Scroll  ${ANSI.dim}g/G${ANSI.reset} Start/End  ${ANSI.dim}s${ANSI.reset} Stats  ${ANSI.dim}/${ANSI.reset} Search  ${ANSI.dim}q${ANSI.reset} Quit`
      );
    }

    const bodyHeight = Math.max(3, height - headerLines.length - footerLines.length - 1);
    let bodyLines;

    if (showStats) {
      bodyLines = renderStatsOverlay(width, bodyHeight);
    } else {
      const rawDiff = getCachedDiff(commit.hash).split(/\r?\n/);
      const maxScroll = Math.max(0, rawDiff.length - bodyHeight);
      scrollOffset = clamp(scrollOffset, 0, maxScroll);
      const visible = rawDiff.slice(scrollOffset, scrollOffset + bodyHeight);
      bodyLines = visible.map((l) => colorizeDiffLine(l, width));
    }

    while (bodyLines.length < bodyHeight) {
      bodyLines.push('');
    }

    const frame = [...headerLines, ...bodyLines, `${ANSI.dim}${'─'.repeat(width)}${ANSI.reset}`, ...footerLines].join('\n');
    process.stdout.write(ANSI.clear + frame);
  }

  function cleanup() {
    stopPlayback();
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.stdin.pause();
    process.stdout.write(ANSI.showCursor + ANSI.altScreenOff);
  }

  function handleSearchSubmit() {
    const q = searchQuery.trim().toLowerCase();
    searchMode = false;
    if (!q) {
      render();
      return;
    }
    const foundIdx = commits.findIndex(
      (c, i) =>
        i !== index &&
        (c.subject.toLowerCase().includes(q) ||
          c.author.toLowerCase().includes(q) ||
          c.shortHash.toLowerCase().startsWith(q))
    );
    if (foundIdx !== -1) {
      index = foundIdx;
      scrollOffset = 0;
      statusNotice = `Jumped to commit ${commits[foundIdx].shortHash} matching "${searchQuery}"`;
    } else {
      statusNotice = `No commit found matching "${searchQuery}"`;
    }
    searchQuery = '';
    render();
  }

  function onKeypress(buf) {
    const key = buf.toString('utf8');
    statusNotice = '';

    if (searchMode) {
      if (key === '\r' || key === '\n') {
        handleSearchSubmit();
      } else if (key === '\x1b') {
        searchMode = false;
        searchQuery = '';
        render();
      } else if (key === '\x7f' || key === '\b') {
        searchQuery = searchQuery.slice(0, -1);
        render();
      } else if (key >= ' ' && key <= '~') {
        searchQuery += key;
        render();
      }
      return;
    }

    if (key === 'q' || key === '\x03') {
      cleanup();
      process.exit(0);
    } else if (key === ' ') {
      if (playing) stopPlayback();
      else startPlayback();
      render();
    } else if (key === '\x1b[D' || key === 'h') {
      stopPlayback();
      index = clamp(index - 1, 0, commits.length - 1);
      scrollOffset = 0;
      render();
    } else if (key === '\x1b[C' || key === 'l') {
      stopPlayback();
      index = clamp(index + 1, 0, commits.length - 1);
      scrollOffset = 0;
      render();
    } else if (key === '\x1b[A' || key === 'k') {
      scrollOffset = Math.max(0, scrollOffset - 2);
      render();
    } else if (key === '\x1b[B' || key === 'j') {
      scrollOffset += 2;
      render();
    } else if (key === 'g') {
      stopPlayback();
      index = 0;
      scrollOffset = 0;
      render();
    } else if (key === 'G') {
      stopPlayback();
      index = commits.length - 1;
      scrollOffset = 0;
      render();
    } else if (key === '+' || key === '=') {
      speedMs = Math.max(200, speedMs - 200);
      if (playing) startPlayback();
      render();
    } else if (key === '-') {
      speedMs = Math.min(4000, speedMs + 200);
      if (playing) startPlayback();
      render();
    } else if (key === 's') {
      showStats = !showStats;
      render();
    } else if (key === '/') {
      stopPlayback();
      searchMode = true;
      searchQuery = '';
      render();
    }
  }

  process.stdout.write(ANSI.altScreenOn + ANSI.hideCursor);
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }
  process.stdin.resume();
  process.stdin.on('data', onKeypress);
  process.stdout.on('resize', render);
  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });

  render();
}
