import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diffFileChanges, getDiffBase } from '../src/git/gitActions';

// The real module only exists inside the extension host.
vi.mock('vscode', () => ({
  l10n: { t: (message: string, ...args: string[]) => message.replace(/\{(\d+)\}/g, (_, i) => args[Number(i)] ?? '') },
}));

describe.each(['sha1', 'sha256'])('getDiffBase in a %s repository', (objectFormat) => {
  let repo: string;

  function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf-8' }).trim();
  }

  function commitFile(name: string): string {
    writeFileSync(join(repo, name), 'hello\n');
    git('add', name);
    git(
      '-c', 'user.name=Test',
      '-c', 'user.email=test@example.com',
      '-c', 'commit.gpgsign=false',
      'commit', '-q', '-m', name,
    );
    return git('rev-parse', 'HEAD');
  }

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'git-revision-graph-'));
    git('init', '-q', `--object-format=${objectFormat}`);
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  it('gives a root commit a base that diffs as all files added', async () => {
    const root = commitFile('a.txt');
    const base = await getDiffBase(repo, root);
    expect(await diffFileChanges(repo, base, root)).toEqual([
      { path: 'a.txt', status: 'added', added: 1, deleted: 0 },
    ]);
  });

  it('uses the parent of a non-root commit', async () => {
    const root = commitFile('a.txt');
    const second = commitFile('b.txt');
    expect(await getDiffBase(repo, second)).toBe(root);
  });
});
