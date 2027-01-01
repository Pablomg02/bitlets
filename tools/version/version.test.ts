/** Runs the script of .github/workflows/version.yml against a GitHub that only exists here. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workflow = readFileSync(join(import.meta.dirname, '../../.github/workflows/version.yml'), 'utf8');
const script = /^( +)script: \|\n((?:\1 .*\n|\n)+)/m.exec(workflow)![2]!;
const AsyncFunction = (async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<void>;
const run = new AsyncFunction('github', 'context', 'core', 'process', 'setTimeout', script);

interface Commit { sha: string; parents: { sha: string }[] }
interface Pull { merge_commit_sha: string; merged_at: string | null; labels: { name: string }[] }
interface Tag { name: string; commit: { sha: string } }
const gone = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

class GitHub {
  commits: Commit[] = []; pulls: Pull[] = []; tags: Tag[] = []; releases: { tag_name: string; prerelease: boolean; since: string | null }[] = [];
  failed: string[] = []; waits = 0; /** What fails: an operation, or a commit that cannot have a tag. */ broken = new Set<string>(); /** Answers about a commit before its pull request is known. */ late = 0;
  merge(sha: string, labels: string[] = [], parents = [this.commits.at(-1)?.sha]) {
    this.commits.push({ sha, parents: parents.flatMap((p) => (p ? [{ sha: p }] : [])) }); this.pulls.push({ merge_commit_sha: sha, merged_at: '2027', labels: labels.map((name) => ({ name })) }); return this;
  }
  /** The commit and everything before it. */
  private before(sha: string): Set<string> { const all = new Set<string>(), left = [sha]; for (let s; (s = left.pop()); ) if (!all.has(s)) { all.add(s); left.push(...this.commits.find((c) => c.sha === s)!.parents.map((p) => p.sha)); } return all; }
  private rest = {
    git: { createRef: async ({ ref, sha }: { ref: string; sha: string }) => { const name = ref.replace('refs/tags/', ''); if (this.broken.has(sha)) throw gone(403); if (this.tags.some((t) => t.name === name)) throw gone(422); this.tags.push({ name, commit: { sha } }); } },
    repos: {
      listTags: async () => ({ data: this.tags }),
      getReleaseByTag: async ({ tag }: { tag: string }) => { const r = this.releases.find((o) => o.tag_name === tag); if (!r) throw gone(404); return { data: r }; },
      generateReleaseNotes: async (o: { previous_tag_name: string }) => ({ data: { body: o.previous_tag_name } }),
      createRelease: async (o: { tag_name: string; body: string; prerelease: boolean }) => { if (this.releases.some((r) => r.tag_name === o.tag_name)) throw gone(422); if (this.broken.has('release')) throw gone(500); assert.ok(this.tags.some((t) => t.name === o.tag_name)); this.releases.push({ tag_name: o.tag_name, prerelease: o.prerelease, since: o.body.startsWith('v') ? o.body : null }); },
      compareCommitsWithBasehead: async ({ basehead }: { basehead: string }) => { const [from, to] = basehead.split('...') as [string, string], old = this.before(from), now = this.before(to); return { data: { commits: this.commits.filter((c) => now.has(c.sha) && !old.has(c.sha)) } }; },
      listPullRequestsAssociatedWithCommit: async ({ commit_sha }: { commit_sha: string }) => ({ data: this.late-- > 0 ? [] : this.pulls.filter((p) => p.merge_commit_sha === commit_sha) }),
    },
  };
  async run(sha = this.commits.at(-1)!.sha, asked?: string) {
    await run({ rest: this.rest, paginate: async (f: (o: unknown) => Promise<{ data: unknown }>, o: unknown, map = (r: { data: unknown }) => r.data) => map(await f(o)) }, { repo: { owner: 'o', repo: 'r' }, sha, eventName: asked === undefined ? 'push' : 'workflow_dispatch' },
      { notice() {}, warning() {}, setFailed: (why: string) => { this.failed.push(why); } }, { env: { ASKED: asked ?? '' } }, (f: () => void) => { this.waits++; f(); });
    return this;
  }
  get said() { return this.tags.map((t) => `${t.name} ${t.commit.sha}`).join(', '); }
}
const MEDIUM = ['size: medium'];

test('each change gets a version, and the label says which number goes up', async () => {
  const g = new GitHub(); await g.merge('a').run(); await g.merge('b').run(); await g.merge('c', MEDIUM).run(); await g.merge('d', ['bug', 'size: mediumish']).run();
  assert.equal(g.said, 'v0.1.0 a, v0.1.1 b, v0.2.0 c, v0.2.1 d'); assert.deepEqual(g.releases.map((r) => r.since), [null, 'v0.1.0', 'v0.1.1', 'v0.2.0']); assert.ok(g.releases.every((r) => r.prerelease));
});

test('a commit without a pull request is a small change', async () => {
  const g = new GitHub(); await g.merge('a').run(); g.merge('b', MEDIUM).pulls.pop(); await g.run(); assert.equal(g.said, 'v0.1.0 a, v0.1.1 b'); assert.equal(g.waits, 2);
  // Nor does one that was closed, or that only contains the commit.
  g.merge('c', MEDIUM).pulls.at(-1)!.merged_at = null; await g.run(); assert.match(g.said, /v0\.1\.2 c$/);
});

test('it waits for GitHub to know where a commit comes from', async () => { const g = new GitHub(); await g.merge('a').run(); g.late = 2; await g.merge('b', MEDIUM).run(); assert.match(g.said, /v0\.2\.0 b$/); });

test('run again, or for a commit that is not the last one, it does not repeat or skip anything', async () => {
  const g = new GitHub(); await g.merge('a').run(); g.merge('b', MEDIUM).merge('c');
  await g.run('b'); await g.run('b'); assert.equal(g.said, 'v0.1.0 a, v0.2.0 b'); await g.run('c'); await g.run('b'); await g.run('a'); await g.run('c');
  assert.equal(g.said, 'v0.1.0 a, v0.2.0 b, v0.2.1 c'); assert.equal(g.releases.length, 3);
});

test('a run that never happened is made up for by the next one', async () => {
  const g = new GitHub(); await g.merge('a').run(); await g.merge('b').merge('c', MEDIUM).merge('d').run(); assert.equal(g.said, 'v0.1.0 a, v0.1.1 b, v0.2.0 c, v0.2.1 d');
});

test('a merge counts once, however many commits it brings', async () => {
  const g = new GitHub(); await g.merge('a').run(); g.commits.push({ sha: 'x', parents: [{ sha: 'a' }] }, { sha: 'y', parents: [{ sha: 'x' }] });
  await g.merge('m', MEDIUM, ['a', 'y']).run(); assert.equal(g.said, 'v0.1.0 a, v0.2.0 m');
});

test('1.0.0 is made by hand, and everything goes on from there', async () => {
  const g = new GitHub(); await g.merge('a').run(); await g.merge('b').run(); await g.run('b', 'v1.0.0'); await g.merge('c').run(); await g.merge('d', MEDIUM).run();
  assert.equal(g.said, 'v0.1.0 a, v0.1.1 b, v1.0.0 b, v1.0.1 c, v1.1.0 d'); assert.deepEqual(g.releases.map((r) => r.prerelease), [true, true, false, false, false]); assert.equal(g.releases[2]!.since, 'v0.1.0');
  for (const no of ['1.1.0', '0.9.0', '2', '1.2.3-beta', '01.2.3', '', '9.9.9; rm -rf', '1.2.9999999']) await g.run('d', no);
  assert.equal(g.failed.length, 8); assert.equal(g.tags.length, 5);
});

test('a version by hand and a change at the same time do not get in the way of each other', async () => {
  const g = new GitHub(); await g.merge('a').run(); g.merge('b'); await Promise.all([g.run('b'), g.run('b', '1.0.0')]); await g.merge('c').run();
  assert.deepEqual(g.tags.map((t) => t.name).sort(), ['v0.1.0', 'v0.1.1', 'v1.0.0', 'v1.0.1']); assert.deepEqual(g.releases.map((r) => r.tag_name).sort(), g.tags.map((t) => t.name).sort());
  // The one by hand finds the tag of the other before its release.
  const h = new GitHub(); await h.merge('a').run(); h.merge('b').tags.push({ name: 'v0.1.1', commit: { sha: 'b' } }); await Promise.all([h.run('b', '1.0.0'), h.run('b')]); assert.deepEqual(h.releases.map((r) => r.tag_name).sort(), ['v0.1.0', 'v0.1.1', 'v1.0.0']);
});

test('versions are compared as numbers, and other tags do not count', async () => {
  const g = new GitHub(); g.merge('a'); for (const name of ['v0.9.0', 'v0.10.0', 'v0.2.0', 'v9', 'v99.0.0-test', 'latest']) g.tags.push({ name, commit: { sha: 'a' } });
  await g.merge('b', MEDIUM).run(); assert.match(g.said, /v0\.11\.0 b$/);
});

test('a tag left without its release gets it in the next run', async () => {
  const g = new GitHub(); await g.merge('a').run(); g.broken.add('release'); await assert.rejects(g.merge('b').run()); assert.equal(g.releases.length, 1); g.broken.clear();
  await g.run(); assert.deepEqual(g.releases.map((r) => r.tag_name), ['v0.1.0', 'v0.1.1']); await g.merge('c').run(); assert.equal(g.said, 'v0.1.0 a, v0.1.1 b, v0.1.2 c');
});

test('a commit that cannot have a tag does not stop the ones after it, and its size is not lost', async () => {
  const g = new GitHub(); await g.merge('a').run(); g.broken.add('b'); await assert.rejects(g.merge('b', MEDIUM).run()); await g.merge('c').run(); assert.equal(g.said, 'v0.1.0 a, v0.2.0 c'); await g.merge('d').run(); assert.match(g.said, /v0\.2\.1 d$/);
});

test('the workflow cannot do more than it says', () => {
  assert.doesNotMatch(workflow, /^\s+(- )?run:|pull_request(_target)?:|actions\/checkout|secrets\./m); assert.equal(script.includes('${{'), false);
  assert.deepEqual([...workflow.matchAll(/uses: (\S+)/g)].map((m) => /^actions\/github-script@[0-9a-f]{40}$/.test(m[1]!)), [true]); assert.match(workflow, /^permissions: \{\}$/m); assert.match(workflow, /^ {4}permissions: \{ contents: write, pull-requests: read \}$/m);
});
