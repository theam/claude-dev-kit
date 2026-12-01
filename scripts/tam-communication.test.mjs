/*
 * tam-communication — deterministic tests for the local knowledge provider, the installer and
 * the plugin's packaging. Behavioural (model) evals live in evals/communication/.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, lstatSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as kb from '../plugins/tam-communication/skills/tam-communication/scripts/comms-knowledge.mjs';
import { install, uninstall, MARKER } from '../plugins/tam-communication/install.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = join(ROOT, 'plugins', 'tam-communication');
const SKILL = join(PLUGIN, 'skills', 'tam-communication');
const TODAY = '2026-12-01';

function tmp() {
  return mkdtempSync(join(tmpdir(), 'tamcomms-'));
}

function person(home, ws, id, fm, body = '') {
  const dir = join(home, 'workspaces', ws, 'people');
  mkdirSync(dir, { recursive: true });
  const lines = Object.entries({ schema: 'tam-knowledge/person@1', id, ...fm }).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`);
  writeFileSync(join(dir, `${id}.md`), `---\n${lines.join('\n')}\n---\n\n# ${fm.name}\n${body}\n\n## Learned preferences\n`);
}

/** Two isolated organizations plus a personal profile. All data synthetic. */
function fixture() {
  const home = tmp();
  kb.init(home, { workspace: 'acme', organization: 'Acme Corp (synthetic)' });
  kb.init(home, { workspace: 'globex', organization: 'Globex (synthetic)', localOnly: true });
  person(home, 'acme', 'dana-reyes', { name: 'Dana Reyes', aliases: ['Dana', '@dreyes'], role: 'cto', last_reviewed: '2026-11-01' }, '\nACME-SECRET-CONTEXT');
  person(home, 'acme', 'sam-lee', { name: 'Sam Lee', aliases: [], role: 'engineer', last_reviewed: '2025-01-01' });
  person(home, 'acme', 'sam-park', { name: 'Sam Park', aliases: [], role: 'product-owner', last_reviewed: '2026-10-01' });
  person(home, 'globex', 'dana-cho', { name: 'Dana Cho', aliases: ['Dana'], role: 'client', last_reviewed: '2026-11-20' }, '\nGLOBEX-SECRET-CONTEXT');
  return home;
}

const noEnv = { HOME: '/nonexistent' };

test('knowledge home: explicit env, then XDG, then ~/.config', () => {
  assert.equal(kb.knowledgeHome({ TAM_KNOWLEDGE_HOME: '/x/k' }), '/x/k');
  assert.equal(kb.knowledgeHome({ XDG_CONFIG_HOME: '/cfg', HOME: '/h' }), '/cfg/tam/knowledge');
  assert.equal(kb.knowledgeHome({ HOME: '/h' }), '/h/.config/tam/knowledge');
});

test('workspace selection precedence: flag > env > path > default > only one', () => {
  const home = fixture();
  writeFileSync(join(home, 'config.json'), JSON.stringify({ defaultWorkspace: 'acme', workspaceByPath: { '/work/globex': 'globex' } }));
  const cfg = kb.loadConfig(home);
  assert.equal(kb.selectWorkspace(home, cfg, { explicit: 'globex', env: { TAM_WORKSPACE: 'acme' }, cwd: '/' }).id, 'globex');
  assert.equal(kb.selectWorkspace(home, cfg, { env: { TAM_WORKSPACE: 'globex' }, cwd: '/' }).selectedBy, 'env');
  assert.deepEqual(kb.selectWorkspace(home, cfg, { env: noEnv, cwd: '/work/globex/repo' }), { id: 'globex', selectedBy: 'path' });
  assert.equal(kb.selectWorkspace(home, cfg, { env: noEnv, cwd: '/elsewhere' }).id, 'acme');
  assert.throws(() => kb.selectWorkspace(home, cfg, { explicit: 'initech', env: noEnv }), /does not exist/);
  assert.throws(() => kb.selectWorkspace(home, cfg, { explicit: '../acme', env: noEnv }), /invalid workspace/);
});

test('several workspaces and no selection: no audience knowledge is loaded', () => {
  const home = fixture();
  writeFileSync(join(home, 'config.json'), JSON.stringify({}));
  const ctx = kb.resolveContext(home, { to: ['Dana Reyes'], env: noEnv, cwd: '/', today: TODAY });
  assert.equal(ctx.workspace.id, null);
  assert.ok(ctx.layers.every((l) => l.kind === 'personal-profile'));
  assert.match(ctx.warnings.join('\n'), /none is selected/);
});

test('cross-client isolation: a person from one workspace is never visible from another', () => {
  const home = fixture();
  const fromGlobex = kb.renderContext(kb.resolveContext(home, { to: ['Dana Reyes', 'Dana'], workspace: 'globex', env: noEnv, today: TODAY }));
  assert.doesNotMatch(fromGlobex, /ACME-SECRET-CONTEXT|dana-reyes/);
  assert.match(fromGlobex, /GLOBEX-SECRET-CONTEXT/);
  const fromAcme = kb.renderContext(kb.resolveContext(home, { to: ['Dana'], workspace: 'acme', env: noEnv, today: TODAY }));
  assert.doesNotMatch(fromAcme, /GLOBEX-SECRET-CONTEXT|dana-cho/);
  assert.match(fromAcme, /ACME-SECRET-CONTEXT/);
  // learned preferences are listed for the active workspace only
  kb.learn(home, 'globex', { target: 'person:dana-cho', kind: 'explicit', text: 'Prefers email over Slack.', today: TODAY });
  assert.equal(kb.listPrefs(home, 'acme').length, 0);
  assert.equal(kb.listPrefs(home, 'globex').length, 1);
});

test('identity: exact alias wins, unique first name matches with a warning, shared first name is ambiguous', () => {
  const home = fixture();
  const people = kb.loadPeople(home, 'acme');
  assert.equal(kb.matchPerson(people, '@dreyes').person.id, 'dana-reyes');
  assert.equal(kb.matchPerson(people, 'dána réyes').person.id, 'dana-reyes');
  const sam = kb.matchPerson(people, 'Sam');
  assert.equal(sam.status, 'ambiguous');
  assert.deepEqual(sam.candidates.map((c) => c.id).sort(), ['sam-lee', 'sam-park']);
  const ctx = kb.resolveContext(home, { to: ['Sam'], workspace: 'acme', env: noEnv, today: TODAY });
  assert.ok(!ctx.layers.some((l) => l.kind === 'person'), 'ambiguous names load no person knowledge');
  assert.equal(kb.matchPerson(people, 'Nobody').status, 'not-found');
});

test('unknown person falls back to role; role aliases resolve to shipped role knowledge', () => {
  const home = fixture();
  const ctx = kb.resolveContext(home, { to: ['Unknown Person'], role: 'CTO', workspace: 'acme', env: noEnv, today: TODAY });
  assert.equal(ctx.recipients[0].status, 'not-found');
  assert.deepEqual(ctx.roles.map((r) => r.id), ['executive']);
  assert.ok(ctx.layers.some((l) => l.kind === 'role' && l.id === 'executive'));
  const none = kb.resolveContext(home, { role: 'astronaut', workspace: 'acme', env: noEnv, today: TODAY });
  assert.match(none.warnings.join('\n'), /no role knowledge/);
});

test('a known person brings their role; relationship survives a role change', () => {
  const home = fixture();
  const ctx = kb.resolveContext(home, { to: ['Dana Reyes'], workspace: 'acme', env: noEnv, today: TODAY });
  assert.equal(ctx.recipients[0].role, 'cto');
  assert.ok(ctx.roles.some((r) => r.id === 'executive'));
  const path = join(home, 'workspaces', 'acme', 'people', 'dana-reyes.md');
  writeFileSync(path, readFileSync(path, 'utf8').replace('role: cto', 'role: engineering-manager'));
  const after = kb.resolveContext(home, { to: ['Dana Reyes'], workspace: 'acme', env: noEnv, today: TODAY });
  assert.ok(after.roles.some((r) => r.id === 'engineering-manager'));
  assert.match(kb.renderContext(after), /ACME-SECRET-CONTEXT/);
});

test('workspace role override layers on top of the shipped role', () => {
  const home = fixture();
  kb.learn(home, 'acme', { target: 'role:executive', kind: 'confirmed', text: 'Lead with business impact.', today: TODAY });
  const ctx = kb.resolveContext(home, { role: 'executive', workspace: 'acme', env: noEnv, today: TODAY });
  const kinds = ctx.layers.filter((l) => l.id === 'executive').map((l) => l.kind);
  assert.deepEqual(kinds, ['role', 'role-override']);
  const viaAlias = kb.resolveContext(home, { role: 'CTO', workspace: 'acme', env: noEnv, today: TODAY });
  assert.deepEqual(viaAlias.layers.filter((l) => l.kind.startsWith('role')).map((l) => l.kind), ['role', 'role-override'],'override found through a shipped alias');
  assert.ok(!kb.resolveContext(home, { role: 'executive', workspace: 'globex', env: noEnv, today: TODAY }).layers.some((l) => l.kind === 'role-override'), 'override stays in its workspace');
});

test('stale and first-name matches produce warnings', () => {
  const home = fixture();
  const ctx = kb.resolveContext(home, { to: ['Sam Lee'], workspace: 'acme', env: noEnv, today: TODAY });
  assert.match(ctx.warnings.join('\n'), /sam-lee: last reviewed \d+ days ago/);
  person(home, 'acme', 'rita-moss', { name: 'Rita Moss', aliases: [], role: 'designer', last_reviewed: TODAY });
  const r = kb.resolveContext(home, { to: ['Rita'], workspace: 'acme', env: noEnv, today: TODAY });
  assert.match(r.warnings.join('\n'), /by first name only/);
});

test('local-only: env, config or workspace each force it; TAM-OS needs both config and workspace opt-in', () => {
  const home = fixture();
  const cfg = kb.loadConfig(home);
  const acme = kb.loadWorkspace(home, 'acme');
  const globex = kb.loadWorkspace(home, 'globex');
  assert.equal(kb.effectiveMode(cfg, acme, {}).localOnly, false);
  assert.equal(kb.effectiveMode(cfg, globex, {}).localOnly, true);
  assert.equal(kb.effectiveMode(cfg, acme, { TAM_KNOWLEDGE_LOCAL_ONLY: '1' }).localOnly, true);
  assert.equal(kb.effectiveMode({ ...cfg, mode: 'local-only' }, acme, {}).localOnly, true);
  assert.equal(kb.effectiveMode(cfg, acme, {}).tamos, 'disabled', 'providers defaults to local only');
  const withTamos = { ...cfg, providers: ['local', 'tamos'] };
  assert.equal(kb.effectiveMode(withTamos, acme, {}).tamos, 'disabled', 'workspace has not opted in');
  assert.equal(kb.effectiveMode(withTamos, { ...acme, allowTamos: true }, {}).tamos, 'allowed');
  assert.equal(kb.effectiveMode(withTamos, { ...acme, allowTamos: true }, { TAM_KNOWLEDGE_LOCAL_ONLY: 'yes' }).tamos, 'disabled');
  const rendered = kb.renderContext(kb.resolveContext(home, { workspace: 'globex', env: noEnv, today: TODAY }));
  assert.match(rendered, /LOCAL-ONLY/);
  assert.match(rendered, /never authorizes an action/);
});

test('works with no knowledge home at all', () => {
  const home = join(tmp(), 'missing');
  const ctx = kb.resolveContext(home, { to: ['Anyone'], role: 'engineer', env: noEnv, today: TODAY });
  assert.equal(ctx.workspace.id, null);
  assert.ok(ctx.layers.every((l) => l.kind === 'role'));
  assert.match(kb.renderContext(ctx), /Engineer/);
});

test('learning: only explicit or confirmed, single short line, no secrets, with provenance', () => {
  const home = fixture();
  assert.throws(() => kb.learn(home, null, { target: 'profile', kind: 'inferred', text: 'x' }), /never persisted/);
  assert.throws(() => kb.learn(home, null, { target: 'profile', kind: 'explicit', text: 'a\nb' }), /single line/);
  assert.throws(() => kb.learn(home, null, { target: 'profile', kind: 'explicit', text: 'token ghp_abcdefghijklmnopqrstuvwxyz12' }), /credential/);
  assert.throws(() => kb.learn(home, null, { target: 'profile', kind: 'explicit', text: 'x'.repeat(281) }), /280/);
  assert.throws(() => kb.learn(home, 'acme', { target: 'person:nobody', kind: 'explicit', text: 'x' }), /add-person/);
  assert.throws(() => kb.learn(home, null, { target: 'person:dana-reyes', kind: 'explicit', text: 'x' }), /active workspace/);
  const saved = kb.learn(home, null, { target: 'profile', kind: 'explicit', text: 'Avoid em dashes.', source: 'user feedback', today: TODAY });
  const file = readFileSync(join(home, 'me', 'communication.md'), 'utf8');
  assert.match(file, new RegExp(`- \\[${saved.id}\\] Avoid em dashes\\. \\(kind: explicit; channel: any; added: ${TODAY}; source: user feedback\\)`));
  assert.ok(file.indexOf(saved.id) > file.indexOf('## Learned preferences'));
});

test('learning: list, append order and forget round-trip; forget leaves other content intact', () => {
  const home = fixture();
  const a = kb.learn(home, 'acme', { target: 'person:dana-reyes', kind: 'explicit', text: 'Already knows the project.', today: TODAY });
  const b = kb.learn(home, 'acme', { target: 'person:dana-reyes', kind: 'confirmed', text: 'Prefers bullets.', channel: 'slack', today: TODAY });
  assert.deepEqual(kb.listPrefs(home, 'acme').map((p) => p.id), [a.id, b.id]);
  kb.forget(home, 'acme', a.id);
  const after = readFileSync(join(home, 'workspaces', 'acme', 'people', 'dana-reyes.md'), 'utf8');
  assert.doesNotMatch(after, new RegExp(a.id));
  assert.match(after, /Prefers bullets\..*channel: slack/);
  assert.match(after, /ACME-SECRET-CONTEXT/);
  assert.throws(() => kb.forget(home, 'globex', b.id), /not found/);
});

test('appendPref inserts inside the section even when another section follows', () => {
  const text = '# P\n\n## Learned preferences\n\n- [pref-00000000] One. (kind: explicit; channel: any; added: 2026-01-01; source: s)\n\n## Notes\nkeep\n';
  const out = kb.appendPref(text, { id: 'pref-11111111', text: 'Two.', kind: 'explicit', channel: 'any', added: TODAY, source: 's' });
  const lines = out.split('\n');
  assert.ok(lines.indexOf('## Notes') > lines.findIndex((l) => l.includes('pref-11111111')));
  assert.equal(kb.parsePrefs(out).length, 2);
});

test('init and add-person never overwrite; add-person flags identity collisions', () => {
  const home = fixture();
  const profile = join(home, 'me', 'communication.md');
  writeFileSync(profile, 'MINE');
  assert.deepEqual(kb.init(home, { workspace: 'acme', organization: 'x' }), []);
  assert.equal(readFileSync(profile, 'utf8'), 'MINE');
  const r = kb.addPerson(home, 'acme', { id: 'dana-white', name: 'Dana White', aliases: ['Dana'], role: 'engineer', today: TODAY });
  assert.deepEqual(r.collisions, ['dana-reyes']);
  assert.throws(() => kb.addPerson(home, 'acme', { id: 'dana-white', name: 'X' }), /already exists/);
  assert.match(kb.doctor(home, { workspace: 'acme', env: noEnv }).issues.join('\n'), /identity collision: "dana"/);
});

test('CLI: resolve prints the bundle; learn honours TAM_KNOWLEDGE_HOME', () => {
  const home = fixture();
  let out = '';
  const stdout = { write: (s) => { out += s; } };
  const env = { TAM_KNOWLEDGE_HOME: home, HOME: '/nonexistent' };
  assert.equal(kb.main(['resolve', '--to', 'Dana Reyes', '--workspace', 'acme', '--channel', 'slack'], { env, cwd: '/', stdout }), 0);
  assert.match(out, /recipient "Dana Reyes": matched → dana-reyes \(role: cto\)/);
  out = '';
  kb.main(['learn', '--target', 'profile', '--kind', 'explicit', '--text', 'No exclamation marks with clients.'], { env, cwd: '/', stdout });
  assert.match(out, /saved pref-[0-9a-f]{8}/);
  out = '';
  kb.main(['list', '--workspace', 'acme', '--json'], { env, cwd: '/', stdout });
  assert.equal(JSON.parse(out).length, 1);
});

test('installer: idempotent, preserves knowledge, refuses foreign dirs, uninstall keeps knowledge', () => {
  const home = tmp();
  const knowledge = join(home, '.config', 'tam', 'knowledge');
  kb.init(knowledge, { workspace: 'acme', organization: 'x' });
  kb.learn(knowledge, null, { target: 'profile', kind: 'explicit', text: 'Keep me.', today: TODAY });
  const before = readFileSync(join(knowledge, 'me', 'communication.md'), 'utf8');
  const log = () => {};
  install({ home, log });
  const again = install({ home, log });
  assert.deepEqual(again.map((r) => r.action), ['update', 'update']);
  for (const d of ['.claude/skills/tam-communication', '.agents/skills/tam-communication']) {
    assert.ok(existsSync(join(home, d, 'SKILL.md')));
    assert.ok(existsSync(join(home, d, MARKER)));
  }
  install({ home, agents: ['claude'], link: true, log });
  assert.ok(lstatSync(join(home, '.claude/skills/tam-communication')).isSymbolicLink());
  assert.equal(readFileSync(join(knowledge, 'me', 'communication.md'), 'utf8'), before);
  const foreign = join(home, '.agents', 'skills', 'tam-communication');
  rmSync(foreign, { recursive: true });
  mkdirSync(foreign);
  writeFileSync(join(foreign, 'SKILL.md'), 'someone else');
  assert.throws(() => install({ home, agents: ['codex'], log }), /not installed by this script/);
  uninstall({ home, log });
  assert.ok(!existsSync(join(home, '.claude/skills/tam-communication')));
  assert.ok(existsSync(join(foreign, 'SKILL.md')), 'uninstall leaves foreign dirs alone');
  assert.equal(readFileSync(join(knowledge, 'me', 'communication.md'), 'utf8'), before);
});

test('packaging: manifests agree, both marketplaces list the plugin, skill is self-contained', () => {
  const claude = JSON.parse(readFileSync(join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8'));
  const codex = JSON.parse(readFileSync(join(PLUGIN, '.codex-plugin', 'plugin.json'), 'utf8'));
  assert.equal(claude.name, 'tam-communication');
  assert.equal(codex.name, claude.name);
  assert.equal(codex.version, claude.version, 'bump both manifests together');
  const cm = JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.ok(cm.plugins.some((p) => p.name === claude.name && p.source === './plugins/tam-communication'));
  const am = JSON.parse(readFileSync(join(ROOT, '.agents', 'plugins', 'marketplace.json'), 'utf8'));
  const entry = am.plugins.find((p) => p.name === claude.name);
  assert.equal(entry?.source?.path, './plugins/tam-communication');
  assert.ok(entry.category && entry.policy?.installation && entry.policy?.authentication);

  const body = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  const fm = body.match(/^---\n([\s\S]*?)\n---/)[1];
  assert.equal(fm.match(/^name:\s*(.+)$/m)[1].trim(), 'tam-communication');
  const description = fm.match(/^description:\s*(.+)$/m)[1];
  assert.ok(description.length <= 1024, `description is ${description.length} chars (Agent Skills max 1024)`);
  assert.ok(body.split('\n').length < 500, 'keep SKILL.md under 500 lines');
  for (const m of body.matchAll(/\]\(((?:references|scripts)\/[^)#]+)/g)) {
    assert.ok(existsSync(join(SKILL, m[1])), `SKILL.md links ${m[1]}, which does not exist`);
  }
  for (const f of readdirSync(join(SKILL, 'references', 'roles')).filter((f) => f !== 'README.md')) {
    const { meta } = kb.parseDoc(readFileSync(join(SKILL, 'references', 'roles', f), 'utf8'));
    assert.equal(`${meta.id}.md`, f, `role file ${f} must declare id ${f.replace('.md', '')}`);
  }
});

test('public repo hygiene: no internal links or personal emails in the shipped skill', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  for (const f of walk(SKILL)) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /notion\.(so|com)|app\.notion|tam-os\.com\/knowledge\/documents|slack\.com\/archives/i, `${f} links internal material`);
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@theagilemonkeys\.com/i, `${f} contains a personal email`);
  }
});
