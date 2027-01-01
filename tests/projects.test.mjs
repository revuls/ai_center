import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
