import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeStats, exportMarkdownTimeline } from '../src/git.js';

const sampleCommits = [
  {
    hash: '1111111111111111111111111111111111111111',
    shortHash: '1111111',
    author: 'Alice',
    email: 'alice@example.com',
    date: '2026-01-01T10:00:00Z',
    relativeDate: '3 months ago',
    subject: 'Initial commit',
    filesChanged: 3,
    insertions: 120,
    deletions: 0,
  },
  {
    hash: '2222222222222222222222222222222222222222',
    shortHash: '2222222',
    author: 'Bob',
    email: 'bob@example.com',
    date: '2026-01-02T12:00:00Z',
    relativeDate: '3 months ago',
    subject: 'Add core engine',
    filesChanged: 2,
    insertions: 80,
    deletions: 10,
  },
  {
    hash: '3333333333333333333333333333333333333333',
    shortHash: '3333333',
    author: 'Alice',
    email: 'alice@example.com',
    date: '2026-01-03T15:00:00Z',
    relativeDate: '3 months ago',
    subject: 'Fix edge case | pipe',
    filesChanged: 1,
    insertions: 5,
    deletions: 2,
  },
];

describe('computeStats', () => {
  it('aggregates commit counts, insertions, deletions, and top authors', () => {
    const stats = computeStats(sampleCommits);
    assert.equal(stats.totalCommits, 3);
    assert.equal(stats.totalInsertions, 205);
    assert.equal(stats.totalDeletions, 12);
    assert.equal(stats.firstDate, '2026-01-01T10:00:00Z');
    assert.equal(stats.lastDate, '2026-01-03T15:00:00Z');
    assert.equal(stats.topAuthors[0].name, 'Alice');
    assert.equal(stats.topAuthors[0].commits, 2);
    assert.equal(stats.topAuthors[1].name, 'Bob');
    assert.equal(stats.topAuthors[1].commits, 1);
  });

  it('handles empty commit list', () => {
    const stats = computeStats([]);
    assert.equal(stats.totalCommits, 0);
    assert.equal(stats.firstDate, null);
    assert.equal(stats.lastDate, null);
    assert.deepEqual(stats.topAuthors, []);
  });
});

describe('exportMarkdownTimeline', () => {
  it('generates a valid Markdown table and escapes pipe characters', () => {
    const md = exportMarkdownTimeline(sampleCommits, 'demo-repo');
    assert.match(md, /# Git Rewind Timeline: demo-repo/);
    assert.match(md, /\*\*Commits:\*\* 3/);
    assert.match(md, /\| 1 \| `1111111` \| 2026-01-01 \| Alice \| \+120 \/ -0 \| Initial commit \|/);
    assert.match(md, /Fix edge case \\\| pipe/);
  });
});
