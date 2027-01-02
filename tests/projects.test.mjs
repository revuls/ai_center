import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = createRequire(import.meta.url)(path.join(ROOT, 'assets/js/core.js'));
const md = (name, extra = '', body = 'Body') => `---\nname: ${name}\ndescription: ${name}, for the project tests\nstatus: stable\n${extra}---\n${body}\n`;
const hook = (tags) => JSON.stringify({ name: 'Hook', description: 'A hook for the project tests', event: 'preToolUse', status: 'stable', tags, script: '#!/bin/sh\nexit 0\n' });
const flow = (agent) => JSON.stringify({ name: 'Flow', description: 'A workflow for the project tests', status: 'stable',
  nodes: [{ id: 's', type: 'start' }, { id: 'do', type: 'step', title: 'Do', agent, instructions: 'Do it' }, { id: 'ok', type: 'human', title: 'Approve' }, { id: 'e', type: 'end' }],
  edges: [{ id: '1', from: 's', to: 'do' }, { id: '2', from: 'do', to: 'ok' }, { id: '3', from: 'ok', to: 'e', label: 'approved' }] });
const LIBRARY = {
  'ai-center.json': '{"workspace":"Acme"}',
  'agents/dev.agent.md': md('Dev', 'skills: [coding]\nknowledge: [glossary]\nhandoffs: [other]\n'),
  'agents/other.agent.md': md('Other'),
  'skills/coding/SKILL.md': '---\nname: coding\ndescription: How to code in the project tests\n---\nCode.\n',
  'knowledge/glossary.md': md('Glossary', '', 'COMMON-TERMS'),
  'knowledge/unused.md': md('Unused'),
  'instructions/rules.instructions.md': md('Rules', 'global: true\n', 'COMMON-RULES'),
  'hooks/guard.hook.json': hook(['guardrail']),
  'hooks/optional.hook.json': hook([]),
  'workflows/flow.workflow.json': flow('dev')
};
const SQUAD = {
  'project.json': '{"name":"Squad","owners":["Ann"],"uses":["workflow:flow"],"targets":["claude"]}',
  'knowledge/glossary.md': md('Squad glossary', '', 'SQUAD-TERMS'),
  'workflows/own.workflow.json': flow('dev')
};
const files = (o) => Object.entries(o).map(([p, content]) => ({ path: p, content }));
const common = () => C.libraryFromFiles(files(LIBRARY));
const project = (extra = {}) => C.projectFromFiles('squad', files({ ...SQUAD, ...extra }));
const keys = (lib) => lib.items.map((i) => i.type + ':' + i.id).sort();
const errors = (p) => C.lintProject(common(), p).filter((i) => i.level === 'error').map((i) => i.msg).join('\n');

test('a project gets what it uses, its dependencies, its own pieces and the mandatory ones, nothing else', () => {
  assert.deepEqual(keys(C.projectLib(common(), project())), ['agent:dev', 'hook:guard', 'instruction:rules', 'knowledge:glossary', 'skill:coding', 'workflow:flow', 'workflow:own']);
});
test('the project version wins inside the common agents', () => {
  const lib = C.projectLib(common(), project());
  const wf = lib.items.find((i) => i.id === 'flow');
  const { full } = C.composeStep(lib, wf, wf.nodes[1], {});
  assert.match(full, /SQUAD-TERMS/);
  assert.doesNotMatch(full, /COMMON-TERMS/);
});
test('guardrail hooks reach every workflow and handoffs to unused agents are left out', () => {
  const lib = C.projectLib(common(), project());
  lib.items.filter((i) => i.type === 'workflow').forEach((w) => assert.deepEqual(w.hooks, ['guard']));
  assert.deepEqual(lib.items.find((i) => i.id === 'dev').handoffs, []);
});
test('the common library is not modified', () => {
  const lib = common(); const before = JSON.stringify(lib);
  C.projectLib(lib, project()); C.lintProject(lib, project());
  assert.equal(JSON.stringify(lib), before);
});
test('mandatory items cannot be replaced', () => {
  const p = project({ 'instructions/rules.instructions.md': md('Rules', 'global: true\n', 'MY-RULES') });
  assert.match(errors(p), /instruction:rules is mandatory/);
  assert.match(C.projectLib(common(), p).items.find((i) => i.id === 'rules').body, /COMMON-RULES/);
});
test('lint: correct project, unknown items, broken references, bad json and replaced agents', () => {
  assert.equal(errors(project()), '');
  assert.match(errors(project({ 'project.json': '{"uses":["agent:nope"]}' })), /agent:nope/);
  assert.match(errors(project({ 'workflows/own.workflow.json': flow('nope') })), /missing agent: nope/);
  assert.match(errors(project({ 'project.json': '{' })), /Invalid project\.json/);
  assert.match(errors(C.projectFromFiles('squad', [])), /Missing project\.json/);
  assert.match(C.lintProject(common(), project({ 'agents/dev.agent.md': md('Mine') })).filter((i) => i.level === 'warn').map((i) => i.msg).join(), /Replaces the common agent:dev/);
});
test('circular references end', () => {
  const p = project({ 'prompts/a.prompt.md': md('A', 'agent: loop\n'), 'agents/loop.agent.md': md('Loop', 'handoffs: [loop]\n') });
  assert.ok(keys(C.projectLib(common(), p)).includes('agent:loop'));
});
test('the same M365 agent gets a different app id in each project', () => {
  const id = (name) => { const lib = C.projectLib(common(), Object.assign(project(), { name })); return JSON.stringify(C.m365Package(lib, lib.items.find((i) => i.id === 'dev'))).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)[0]; };
  assert.notEqual(id('One'), id('Two'));
});

/* ---------- CLI ---------- */
let dir;
const put = (base, o) => Object.entries(o).forEach(([rel, text]) => { const f = path.join(dir, base, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); });
const aic = (...args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/aic.mjs'), ...args, '--lib', path.join(dir, 'library')], { input: '', encoding: 'utf8', cwd: dir, timeout: 30000 }); return { code: r.status, out: r.stdout + r.stderr }; };
before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aic-projects-'));
  put('library', LIBRARY); put('projects/squad', SQUAD);
  put('.', { 'claude.mjs': `#!${process.execPath}\nlet s = process.argv.join(' ');\nprocess.stdin.on('data', (d) => { s += d; }).on('end', () => console.log(JSON.stringify({ type: 'result', result: /SQUAD-TERMS/.test(s) ? 'SQUAD' : 'COMMON' })));\n` });
  fs.chmodSync(path.join(dir, 'claude.mjs'), 0o755);
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('export --project uses its targets and leaves the rest out', () => {
  const out = path.join(dir, 'out');
  assert.equal(aic('export', '--project', 'squad', '--out', out).code, 0);
  assert.ok(fs.existsSync(path.join(out, '.claude/agents/dev.md')));
  assert.ok(!fs.existsSync(path.join(out, '.claude/agents/other.md')));
  assert.ok(!fs.existsSync(path.join(out, '.github')));
});
test('run --project uses the project context and resume remembers it', () => {
  const runs = path.join(dir, 'runs');
  const r = aic('run', 'own', '--project', 'squad', '--provider', 'claude-code', '--claude-bin', path.join(dir, 'claude.mjs'), '--runs', runs, '--cwd', dir);
  assert.equal(r.code, 2, r.out);
  const folder = path.join(runs, fs.readdirSync(runs).find((n) => n.endsWith('-own')));
  assert.equal(aic('resume', folder, '--approve', '--project', 'other', '--runs', runs).code, 1);
  const done = aic('resume', folder, '--approve', '--runs', runs);
  assert.equal(done.code, 0, done.out);
  assert.equal(JSON.parse(fs.readFileSync(path.join(folder, 'run.json'), 'utf8')).steps.find((s) => s.type === 'step').output, 'SQUAD');
});
test('unknown projects and commands without project support are refused, without touching the bundle', () => {
  assert.match(aic('list', '--project', 'nope').out, /Project not found: nope/);
  assert.match(aic('list', '--project', '../library').out, /Project not found/);
  assert.match(aic('list', '--project').out, /Project not found/);
  const r = aic('bundle', '--project', 'squad');
  assert.equal(r.code, 1);
  assert.ok(!fs.existsSync(path.join(dir, 'library/library.bundle.js')));
});
test('new creates projects and pieces inside them, and lint without --project checks them', () => {
  assert.equal(aic('new', 'project', 'Equipo Móvil').code, 0);
  assert.ok(fs.existsSync(path.join(dir, 'projects/equipo-movil/project.json')));
  assert.equal(aic('new', 'project', 'Equipo Móvil').code, 1);
  assert.equal(aic('new', 'agent', 'Helper', '--project', 'equipo-movil').code, 0);
  assert.ok(fs.existsSync(path.join(dir, 'projects/equipo-movil/agents/helper.agent.md')));
  assert.equal(aic('lint').code, 0);
  put('projects/broken', { 'project.json': '{"name":"Broken","owners":["Ann"],"uses":["agent:nope"]}' });
  const r = aic('lint');
  assert.equal(r.code, 1);
  assert.match(r.out, /project:broken/);
});

/* ---------- app: bundle, local server and store ---------- */
test('the bundle keeps the projects, and without projects its format does not change', () => {
  const b = C.parseBundle(C.serializeBundle(common(), [project()]));
  const back = C.projectFromFiles(b.projects[0].id, b.projects[0].files);
  assert.deepEqual(keys(C.projectLib(C.libraryFromFiles(b.files), back)), keys(C.projectLib(common(), project())));
  assert.deepEqual([back.name, back.owners, back.targets], ['Squad', ['Ann'], ['claude']]);
  assert.equal('projects' in C.parseBundle(C.serializeBundle(common(), [])), false);
  // A broken project.json is still reported after going through the bundle
  const bad = C.parseBundle(C.serializeBundle(common(), [project({ 'project.json': '{' })])).projects[0];
  assert.match(C.projectFromFiles(bad.id, bad.files).problem, /Invalid project\.json/);
});
test('sharing an own item: what stops it and what the person is told', () => {
  const plan = (extra, key, others = []) => { const p = project(extra); return C.planShare(common(), [p, ...others], 'squad', key); };
  const ok = plan({}, 'workflow:own');
  assert.deepEqual([ok.blockers, ok.notes], [[], []]);
  assert.deepEqual(JSON.parse(ok.manifest).uses, ['workflow:flow', 'workflow:own']);
  assert.match(plan({}, 'knowledge:glossary').blockers.join(), /overwrite/);
  assert.throws(() => plan({}, 'agent:dev'), /not an own item/);
  const mine = { 'agents/mine.agent.md': md('Mine', 'knowledge: [glossary, secret]\n'), 'knowledge/secret.md': md('Secret') };
  assert.match(plan(mine, 'agent:mine').blockers.join(), /knowledge:secret, which is also only in Squad/);
  assert.match(plan({ 'agents/mine.agent.md': md('Mine', 'knowledge: [glossary]\n') }, 'agent:mine').notes.join(), /its own knowledge:glossary/);
  assert.match(plan({ 'hooks/ours.hook.json': hook(['guardrail']) }, 'hook:ours').notes.join(), /every project/);
  const other = C.projectFromFiles('other', files({ 'project.json': '{"name":"Other","owners":["Bo"]}', 'hooks/ours.hook.json': hook([]), 'workflows/own.workflow.json': flow('dev') }));
  assert.match(plan({}, 'workflow:own', [other]).notes.join(), /Other has its own workflow:own/);
  assert.match(plan({ 'hooks/ours.hook.json': hook(['guardrail']) }, 'hook:ours', [other]).blockers.join(), /projects\/other.*mandatory/);
});
test('editing a project: keeps what the form does not know and stops conflicts and new errors', () => {
  const raw = '{"name":"Squad","uses":["workflow:flow","agent:gone"],"extra":{"a":1}}';
  const p = project({ 'project.json': raw });
  const data = { name: 'Squad', uses: p.uses, owners: [], targets: [] };
  const change = (extra, base = raw) => C.editProject(common(), p, { ...data, ...extra }, base);
  assert.equal(change({}), raw); // nothing changed: not even the format
  assert.deepEqual(JSON.parse(change({ name: 'New name', owners: ['Ann'], evil: 1 })), { name: 'New name', uses: ['workflow:flow', 'agent:gone'], extra: { a: 1 }, owners: ['Ann'] });
  assert.deepEqual(JSON.parse(change({ uses: [] })).uses, []);
  assert.throws(() => change({ uses: ['agent:nope'] }), /agent:nope/);
  assert.throws(() => change({ targets: ['fax'] }), /fax/);
  assert.throws(() => change({ name: ' ' }), /name/);
  assert.throws(() => change({}, '{}'), /Somebody/);
});
test('serve: a fresh bundle with the projects, and checks and hooks of the chosen project', async () => {
  const check = JSON.stringify({ name: 'Check', description: 'A check for the project tests', nodes: [{ id: 's', type: 'start' }, { id: 'c', type: 'check', title: 'C', command: 'echo from-the-squad' }, { id: 'e', type: 'end' }], edges: [{ id: '1', from: 's', to: 'c' }, { id: '2', from: 'c', to: 'e', label: 'pass' }] });
  put('projects/squad', { 'workflows/verify.workflow.json': check, 'hooks/mine.hook.json': hook([]) });
  const port = 20000 + Math.floor(Math.random() * 20000);
  const server = spawn(process.execPath, [path.join(ROOT, 'cli/aic.mjs'), 'serve', '--port', String(port), '--cwd', dir, '--lib', path.join(dir, 'library'), '--claude-bin', path.join(dir, 'claude.mjs')], { stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}`;
  const post = (api, body) => fetch(url + api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, text: await r.text() }));
  try {
    let text = '';
    for (let i = 0; i < 100 && !text; i++) { try { text = await (await fetch(url + '/library/library.bundle.js')).text(); } catch (e) { await new Promise((r) => setTimeout(r, 50)); } }
    assert.ok(C.parseBundle(text).projects.some((p) => p.id === 'squad'));
    assert.match((await post('/api/check', { workflow: 'verify', node: 'c', project: 'squad' })).text, /from-the-squad/);
    assert.equal((await post('/api/check', { workflow: 'verify', node: 'c' })).status, 404);
    assert.equal((await post('/api/check', { workflow: 'verify', node: 'c', project: '../library' })).status, 400);
    const agent = (extra) => post('/api/agent', { cli: 'claude', prompt: 'x', hooks: ['mine'], stream: true, ...extra });
    assert.doesNotMatch((await agent({ project: 'squad' })).text, /hooks not found/);
    assert.match((await agent({})).text, /hooks not found/);
    const create = (body) => post('/api/projects', body);
    const made = await create({ name: 'Nuevo Área', owners: ['Ann'], uses: ['workflow:flow'], targets: ['m365'], evil: 'x' });
    assert.equal(made.status, 200, made.text);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'projects/nuevo-area/project.json'), 'utf8')), { name: 'Nuevo Área', description: '', area: '', owners: ['Ann'], uses: ['workflow:flow'], targets: ['m365'] });
    assert.ok(C.parseBundle(fs.readFileSync(path.join(dir, 'library/library.bundle.js'), 'utf8')).projects.some((p) => p.id === 'nuevo-area'));
    assert.match((await create({ name: 'Squad', uses: [] })).text, /Already exists/);
    assert.equal(fs.readFileSync(path.join(dir, 'projects/squad/project.json'), 'utf8'), SQUAD['project.json']);
    assert.match((await create({ name: 'Other', uses: ['agent:nope'] })).text, /agent:nope/);
    assert.equal((await create({ name: '../..' })).status, 400);
    assert.match((await create({ name: '../escape' })).text, /"id":"escape"/);
    assert.ok(!fs.existsSync(path.join(dir, 'escape')));
    const foreign = await fetch(url + '/api/projects', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{"name":"Evil"}' });
    assert.equal(foreign.status, 403);
    const edit = (project, base, data) => post('/api/projects/edit', { project, base, data });
    const wanted = { name: 'Squad', owners: ['Ann'], uses: ['agent:dev'], targets: ['claude'] };
    assert.equal((await edit('squad', SQUAD['project.json'], wanted)).status, 200);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'projects/squad/project.json'), 'utf8')), wanted);
    assert.match((await edit('squad', SQUAD['project.json'], wanted)).text, /Somebody/);
    assert.equal((await edit('../library', null, wanted)).status, 400);
    assert.equal((await edit('squad', null, null)).status, 400);
    put('projects/squad', SQUAD);
    // Sharing moves the files as they are and keeps the other fields of project.json
    const at = (rel) => path.join(dir, rel);
    const share = (key, notes = []) => post('/api/projects/share', { project: 'squad', key, notes });
    put('projects/squad', { 'skills/mine/SKILL.md': '---\nname: mine\ndescription: A skill of the squad for the project tests\n---\nDo it.\n', 'skills/mine/scripts/run.sh': '#!/bin/sh\n', 'skills/stays/SKILL.md': '---\nname: stays\ndescription: Another skill of the squad for the tests\n---\nX\n' });
    fs.chmodSync(at('projects/squad/skills/mine/scripts/run.sh'), 0o755);
    const source = fs.readFileSync(at('projects/squad/skills/mine/SKILL.md'), 'utf8');
    const shared = await share('skill:mine');
    assert.equal(shared.status, 200, shared.text);
    assert.equal(fs.readFileSync(at('library/skills/mine/SKILL.md'), 'utf8'), source);
    assert.ok(fs.statSync(at('library/skills/mine/scripts/run.sh')).mode & 0o100);
    assert.ok(!fs.existsSync(at('projects/squad/skills/mine')));
    assert.deepEqual(JSON.parse(fs.readFileSync(at('projects/squad/project.json'), 'utf8')), { ...JSON.parse(SQUAD['project.json']), uses: ['workflow:flow', 'skill:mine'] });
    const fresh = C.parseBundle(fs.readFileSync(at('library/library.bundle.js'), 'utf8'));
    assert.ok(fresh.files.some((f) => f.path === 'skills/mine/SKILL.md'));
    for (const key of ['skill:mine', 'knowledge:glossary', 'agent:dev', 'skill:../../x']) assert.equal((await share(key)).status, 400, key);
    assert.match((await share('skill:stays', ['something else'])).text, /changed/);
    assert.equal((await post('/api/projects/share', { project: '../library', key: 'skill:coding', notes: [] })).status, 400);
    assert.ok(fs.existsSync(at('projects/squad/skills/stays/SKILL.md')));
    assert.match(fs.readFileSync(at('library/knowledge/glossary.md'), 'utf8'), /COMMON-TERMS/);
    fs.rmSync(at('library/skills/mine'), { recursive: true }); fs.rmSync(at('projects/squad/skills'), { recursive: true });
    put('projects/squad', SQUAD);
    fs.rmSync(path.join(dir, 'library/library.bundle.js'));
  } finally { server.kill(); }
});
test('store: a project filters the view, cannot be edited and never reaches the common library', async () => {
  const saved = {};
  const window = { AIC: { core: C, debounce: (f) => f }, AIC_BUNDLE: C.parseBundle(C.serializeBundle(common(), [project()])), localStorage: null };
  const localStorage = { getItem: (k) => (k in saved ? saved[k] : null), setItem: (k, v) => { saved[k] = String(v); }, removeItem: (k) => { delete saved[k]; } };
  window.localStorage = localStorage;
  new Function('window', 'localStorage', fs.readFileSync(path.join(ROOT, 'assets/js/store.js'), 'utf8'))(window, localStorage);
  const S = window.AIC.store;
  S.loadFromBundle();
  assert.equal(S.lib.items.length, common().items.length);
  S.setProject('squad');
  assert.match(S.get('knowledge', 'glossary').body, /SQUAD-TERMS/);
  assert.equal(S.fileOf(S.get('knowledge', 'glossary')), 'projects/squad/knowledge/glossary.md');
  const dev = C.clone(S.get('agent', 'dev'));
  await assert.rejects(S.save(dev), /read-only/);
  await assert.rejects(S.remove(dev), /read-only/);
  await assert.rejects(S.importFiles([]), /read-only/);
  assert.match(S.common.items.find((i) => i.id === 'glossary').body, /COMMON-TERMS/);
  // An edit in the common library is seen when going back to the project
  S.setProject('');
  await S.save(Object.assign(C.clone(S.get('agent', 'dev')), { body: 'EDITED' }));
  S.setProject('squad');
  assert.equal(S.get('agent', 'dev').body, 'EDITED');
  window.location = { protocol: 'file:' };
  await assert.rejects(S.createProject({ name: 'Nowhere' }), /Connect the AI Center folder/);
  S.setProject('gone');
  assert.equal(S.project, null);
});
test('store: with the folder connected, looking at a project never filters the files of /library', async () => {
  const root = fs.mkdtempSync(path.join(dir, 'folder-'));
  const rel = path.basename(root);
  put(rel + '/library', LIBRARY); put(rel + '/projects/squad', SQUAD);
  // Minimal File System Access API over the disk
  const handle = (full) => ({
    kind: 'directory', name: path.basename(full),
    async *entries() { for (const d of fs.readdirSync(full, { withFileTypes: true })) yield [d.name, d.isDirectory() ? handle(path.join(full, d.name)) : file(path.join(full, d.name))]; },
    async getDirectoryHandle(n, o) { const p = path.join(full, n); if (!fs.existsSync(p)) { if (!(o && o.create)) throw new Error('NotFound'); fs.mkdirSync(p); } return handle(p); },
    async getFileHandle(n, o) { const p = path.join(full, n); if (!fs.existsSync(p) && !(o && o.create)) throw new Error('NotFound'); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) throw new Error('TypeMismatch'); return file(p); },
    async removeEntry(n, o) { fs.rmSync(path.join(full, n), o); }
  });
  const file = (full) => ({
    kind: 'file', name: path.basename(full),
    async getFile() { const b = fs.readFileSync(full); return { size: b.length, text: async () => b.toString('utf8'), arrayBuffer: async () => b }; },
    async createWritable() { let data = ''; return { write: async (x) => { data = x; }, close: async () => fs.writeFileSync(full, data) }; }
  });
  const saved = {};
  const localStorage = { getItem: (k) => (k in saved ? saved[k] : null), setItem: (k, v) => { saved[k] = String(v); }, removeItem: (k) => { delete saved[k]; } };
  const window = { AIC: { core: C, debounce: (f) => f }, localStorage };
  new Function('window', 'localStorage', fs.readFileSync(path.join(ROOT, 'assets/js/store.js'), 'utf8'))(window, localStorage);
  const S = window.AIC.store;
  const bundle = () => C.parseBundle(fs.readFileSync(path.join(root, 'library/library.bundle.js'), 'utf8'));
  await S.useRoot(handle(root), { silent: true });
  assert.deepEqual(S.projects.map((p) => p.id), ['squad']);
  const all = bundle().files.length;
  S.setProject('squad');
  await S.useRoot(handle(root), { silent: true });
  await S.refresh();
  await S.saveConfig({ organization: 'Acme Inc' });
  await S.writeBundle();
  assert.equal(bundle().files.length, all);
  assert.deepEqual(bundle().projects.map((p) => p.id), ['squad']);
  const config = JSON.parse(fs.readFileSync(path.join(root, 'library/ai-center.json'), 'utf8'));
  assert.deepEqual([config.workspace, config.organization], ['Acme', 'Acme Inc']);
  assert.equal(fs.readFileSync(path.join(root, 'library/knowledge/glossary.md'), 'utf8'), LIBRARY['knowledge/glossary.md']);
  assert.equal(fs.readFileSync(path.join(root, 'projects/squad/project.json'), 'utf8'), SQUAD['project.json']);
  const on = (p) => path.join(root, p);
  put(rel + '/projects/squad/skills/mine', { 'SKILL.md': '---\nname: mine\ndescription: A skill of the squad for the project tests\n---\nDo it.\n', 'assets/logo.bin': 'x' });
  await S.refresh();
  assert.deepEqual(S.planShare('workflow:own').notes, []);
  await S.shareItem('skill:mine', []);
  assert.deepEqual([fs.existsSync(on('library/skills/mine/SKILL.md')), fs.readFileSync(on('library/skills/mine/assets/logo.bin'), 'utf8'), fs.existsSync(on('projects/squad/skills/mine'))], [true, 'x', false]);
  assert.deepEqual([S.get('skill', 'mine')._project, S.project.uses], [undefined, ['workflow:flow', 'skill:mine']]);
  assert.ok(bundle().files.some((f) => f.path === 'skills/mine/SKILL.md'));
  const text = S.project.manifest;
  await S.editProject({ name: 'Squad', owners: ['Ann', 'Bo'], uses: ['skill:mine', 'workflow:flow'], targets: ['claude'] }, text);
  assert.deepEqual([S.project.owners, S.project.uses], [['Ann', 'Bo'], ['skill:mine', 'workflow:flow']]);
  assert.match(JSON.stringify(bundle().projects), /Bo/);
  await assert.rejects(S.editProject({ name: 'Squad' }, text), /Somebody/);
  // project.json cannot be written: nothing moves
  put(rel + '/projects/squad/skills/fails', { 'SKILL.md': '---\nname: fails\ndescription: Another skill of the squad for the tests\n---\nX\n' });
  await S.refresh();
  fs.chmodSync(on('projects/squad/project.json'), 0o444);
  if (process.getuid && process.getuid() !== 0) {
    await assert.rejects(S.shareItem('skill:fails', []));
    assert.deepEqual([fs.existsSync(on('projects/squad/skills/fails/SKILL.md')), fs.existsSync(on('library/skills/fails'))], [true, false]);
  }
  fs.chmodSync(on('projects/squad/project.json'), 0o644);
  await S.createProject({ name: 'Equipo Dos', uses: ['agent:dev'] });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'projects/equipo-dos/project.json'), 'utf8')).uses, ['agent:dev']);
  assert.deepEqual(bundle().projects.map((p) => p.id), ['equipo-dos', 'squad']);
  await assert.rejects(S.createProject({ name: 'equipo dos' }), /Already exists/);
  await assert.rejects(S.createProject({ name: ' ' }), /name/);
  await assert.rejects(S.createProject({ name: 'Bad', uses: ['agent:nope'] }), /agent:nope/);
  fs.mkdirSync(path.join(root, 'projects/late')); // created by somebody else after loading
  await assert.rejects(S.createProject({ name: 'Late' }), /Reload/);
  assert.deepEqual(fs.readdirSync(path.join(root, 'projects/late')), []);
});
