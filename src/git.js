import { execFileSync } from 'node:child_process';
import path from 'node:path';

/**
 * Run a git command safely in the given working directory.
 * @param {string[]} args
 * @param {string} cwd
 * @returns {string}
 */
export function runGit(args, cwd = process.cwd()) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * Verify that `cwd` is inside a git repository and return the repo root.
 * @param {string} cwd
 * @returns {string}
 */
export function getRepoRoot(cwd = process.cwd()) {
  const out = runGit(['rev-parse', '--show-toplevel'], cwd).trim();
  return path.resolve(out);
}

/**
 * Parse a `git log` stream formatted with custom delimiters into commit objects.
 * Returned in chronological order (oldest -> newest) for timeline playback.
 *
 * @param {object} options
 * @param {string} [options.cwd]
 * @param {string} [options.targetPath]
 * @param {number} [options.limit]
 * @param {string} [options.author]
 * @returns {Array<object>}
 */
export function loadCommits({ cwd = process.cwd(), targetPath = '', limit = 200, author = '' } = {}) {
  const SEP = '---GIT-REWIND-COMMIT---';
  const FIELD = '---GIT-REWIND-FIELD---';
  const format = `${SEP}%H${FIELD}%h${FIELD}%an${FIELD}%ae${FIELD}%aI${FIELD}%ar${FIELD}%s`;

  const args = [
    'log',
    `--max-count=${limit}`,
    `--format=${format}`,
    '--shortstat',
  ];

  if (author) {
    args.push(`--author=${author}`);
  }

  if (targetPath) {
    args.push('--follow', '--', targetPath);
  }

  const raw = runGit(args, cwd);
  const blocks = raw.split(SEP).filter((b) => b.trim().length > 0);

  const commits = blocks.map((block) => {
    const lines = block.trim().split(/\r?\n/);
    const [hash, shortHash, authorName, authorEmail, isoDate, relativeDate, ...subjectParts] =
      lines[0].split(FIELD);
    const subject = subjectParts.join(FIELD);

    let filesChanged = 0;
    let insertions = 0;
    let deletions = 0;

    const statLine = lines.slice(1).join(' ').trim();
    if (statLine) {
      const filesMatch = statLine.match(/(\d+)\s+files?\s+changed/);
      const insMatch = statLine.match(/(\d+)\s+insertions?\(\+\)/);
      const delMatch = statLine.match(/(\d+)\s+deletions?\(-\)/);
      if (filesMatch) filesChanged = Number(filesMatch[1]);
      if (insMatch) insertions = Number(insMatch[1]);
      if (delMatch) deletions = Number(delMatch[1]);
    }

    return {
      hash,
      shortHash,
      author: authorName,
      email: authorEmail,
      date: isoDate,
      relativeDate,
      subject,
      filesChanged,
      insertions,
      deletions,
    };
  });

  // Reverse so index 0 is the oldest commit and last index is the latest commit
  return commits.reverse();
}

/**
 * Fetch the diff for a specific commit (optionally scoped to targetPath).
 * @param {string} hash
 * @param {object} options
 * @param {string} [options.cwd]
 * @param {string} [options.targetPath]
 * @returns {string}
 */
export function getCommitDiff(hash, { cwd = process.cwd(), targetPath = '' } = {}) {
  const args = ['show', '--stat', '--patch', '--color=never', hash];
  if (targetPath) {
    args.push('--', targetPath);
  }
  return runGit(args, cwd);
}

/**
 * Compute aggregate statistics across loaded commits.
 * @param {Array<object>} commits
 */
export function computeStats(commits) {
  const authors = new Map();
  let totalInsertions = 0;
  let totalDeletions = 0;

  for (const c of commits) {
    totalInsertions += c.insertions;
    totalDeletions += c.deletions;
    const prev = authors.get(c.author) || { name: c.author, commits: 0, insertions: 0, deletions: 0 };
    prev.commits += 1;
    prev.insertions += c.insertions;
    prev.deletions += c.deletions;
    authors.set(c.author, prev);
  }

  const topAuthors = [...authors.values()].sort((a, b) => b.commits - a.commits);

  return {
    totalCommits: commits.length,
    totalInsertions,
    totalDeletions,
    firstDate: commits[0]?.date ?? null,
    lastDate: commits[commits.length - 1]?.date ?? null,
    topAuthors,
  };
}

/**
 * Export commit history to a clean Markdown timeline report.
 * @param {Array<object>} commits
 * @param {string} label
 * @returns {string}
 */
export function exportMarkdownTimeline(commits, label = 'Repository') {
  const stats = computeStats(commits);
  const lines = [
    `# Git Rewind Timeline: ${label}`,
    '',
    `- **Commits:** ${stats.totalCommits}`,
    `- **Total Insertions:** +${stats.totalInsertions}`,
    `- **Total Deletions:** -${stats.totalDeletions}`,
    `- **Top Contributors:** ${stats.topAuthors.slice(0, 5).map((a) => `${a.name} (${a.commits})`).join(', ')}`,
    '',
    '## Commit Timeline (Oldest → Latest)',
    '',
    '| # | Hash | Date | Author | Changes | Message |',
    '|---|------|------|--------|---------|---------|',
  ];

  commits.forEach((c, idx) => {
    const dateStr = c.date ? c.date.slice(0, 10) : '';
    const changes = `+${c.insertions} / -${c.deletions}`;
    const msg = c.subject.replace(/\|/g, '\\|');
    lines.push(`| ${idx + 1} | \`${c.shortHash}\` | ${dateStr} | ${c.author} | ${changes} | ${msg} |`);
  });

  return lines.join('\n') + '\n';
}
