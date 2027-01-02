import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../cli/aic.mjs');
let dir;

before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aic-test-'));
  const write = (rel, text) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  write('library/ai-center.json', '{}');
  write('library/agents/dev.agent.md', '---\nname: Dev\ndescription: Writes code for the tests\nmodel: Claude Opus 5.5\n---\nYou write code.\n');
  write('library/workflows/review.workflow.json', JSON.stringify({
    name: 'Review', description: 'Step then review', inputs: [{ name: 'topic', label: 'Topic', required: true }],
    nodes: [{ id: 'start', type: 'start', title: 'Start' }, { id: 'do', type: 'step', title: 'Do', agent: 'dev', instructions: 'Do {{topic}}' }, { id: 'ok', type: 'human', title: 'Approve' }, { id: 'end', type: 'end', title: 'End' }],
    edges: [{ id: 'a', from: 'start', to: 'do' }, { id: 'b', from: 'do', to: 'ok' }, { id: 'c', from: 'ok', to: 'end', label: 'approved' }]
  }));
  // Fake Claude Code: answers with the --model it received
  write('claude.mjs', `#!${process.execPath}\nconst i = process.argv.indexOf('--model');\nconsole.log(JSON.stringify({ type: 'result', result: 'MODEL=' + (i < 0 ? 'default' : process.argv[i + 1]) }));\n`);
  fs.chmodSync(path.join(dir, 'claude.mjs'), 0o755);
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

let n = 0;
function run(args, input = '') {
  const runs = path.join(dir, 'runs-' + (++n));
  const r = spawnSync(process.execPath, [CLI, 'run', 'review', '--lib', path.join(dir, 'library'), '--runs', runs, '--provider', 'claude-code', '--claude-bin', path.join(dir, 'claude.mjs'), '--cwd', dir, ...args], { input, encoding: 'utf8', timeout: 30000 });
  const sub = fs.existsSync(runs) ? fs.readdirSync(runs)[0] : null;
  const file = sub && path.join(runs, sub, 'run.json');
  return { code: r.status, out: r.stdout + r.stderr, json: file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null };
}

test('without a terminal a human review is left pending (exit 2), never approved', () => {
  const r = run(['--input', 'topic=x']);
  assert.equal(r.code, 2, r.out);
  assert.equal(r.json.status, 'pending-review');
});
test('--auto-approve and piped answers still approve', () => {
  assert.equal(run(['--input', 'topic=x', '--auto-approve']).json.status, 'completed');
  assert.equal(run(['--input', 'topic=x'], 'y\n').json.status, 'completed');
});
test('a missing required input stops the run before calling the AI', () => {
  const r = run(['--auto-approve']);
  assert.equal(r.code, 1);
  assert.equal(r.json, null);
  assert.match(r.out, /Topic/);
});
test('steps run with the agent model; --model is the default and --force-model overrides', () => {
  const out = (args) => run(['--input', 'topic=x', '--auto-approve', ...args]).json.steps.find((s) => s.type === 'step');
  assert.equal(out(['--model', 'haiku']).output, 'MODEL=claude-opus-5-5');
  const forced = out(['--model', 'haiku', '--force-model']);
  assert.equal(forced.output, 'MODEL=haiku');
  assert.equal(forced.model, 'haiku');
});

/* ---------- eval / improve ---------- */
function labLib() {
  const root = fs.mkdtempSync(path.join(dir, 'lab-'));
  const write = (rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  write('library/ai-center.json', '{}');
  write('library/skills/greet/SKILL.md', '---\nname: greet\ndescription: Writes greetings for customers. Use it when a message needs a greeting.\nmetadata:\n  title: Greet\n  status: stable\n  version: "1.0.0"\n---\n\nSay something.\n');
  write('library/skills/greet/evals/evals.json', JSON.stringify({ target: 90, cases: [
    { id: 'a', prompt: 'Greet Ann', checks: [{ type: 'contains', value: 'HELLO' }] },
    { id: 'b', prompt: 'Greet Bob', holdout: true, checks: [{ type: 'contains', value: 'HELLO' }] }] }));
  // Fake AI: says HELLO only when the skill tells it to; the improver adds that rule. Reports its folder and flags.
  write('claude.mjs', `#!${process.execPath}
import fs from 'node:fs';
const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv[i + 1]; };
fs.appendFileSync(${JSON.stringify(path.join(root, 'calls.log'))}, JSON.stringify({ files: fs.readdirSync('.'), mode: arg('--permission-mode'), model: arg('--model') }) + '\\n');
const sys = arg('--append-system-prompt');
const result = sys.startsWith('You improve') ? '<summary>Say hello</summary><skill_body>Always say HELLO.</skill_body>' : sys.includes('HELLO') ? 'HELLO' : 'hey';
console.log(JSON.stringify({ type: 'result', result }));
`);
  fs.chmodSync(path.join(root, 'claude.mjs'), 0o755);
  const cli = (args, input = '') => spawnSync(process.execPath, [CLI, ...args, '--lib', path.join(root, 'library'), '--runs', path.join(root, 'runs'), '--provider', 'claude-code', '--claude-bin', path.join(root, 'claude.mjs')], { input, encoding: 'utf8', timeout: 60000 });
  const read = () => fs.readFileSync(path.join(root, 'library/skills/greet/SKILL.md'), 'utf8');
  return { root, cli, read };
}
test('eval exits 1 below the target and runs isolated, without tools', () => {
  const L = labLib();
  const r = L.cli(['eval', 'greet', '--model', 'haiku', '--judge-model', 'opus']);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const calls = fs.readFileSync(path.join(L.root, 'calls.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(calls.every((x) => x.files.length === 0 && x.mode === 'dontAsk' && x.model === 'haiku'));
});
test('improve without a terminal leaves the proposal pending; --apply saves it once', () => {
  const L = labLib(); const before = L.read();
  const r = L.cli(['improve', 'greet']);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.equal(L.read(), before);
  const run = path.join(L.root, 'runs', fs.readdirSync(path.join(L.root, 'runs'))[0]);
  assert.equal(L.cli(['improve', 'greet', '--apply', run]).status, 0);
  assert.match(L.read(), /Always say HELLO/);
  assert.match(L.read(), /1\.0\.1/);
  assert.equal(L.cli(['improve', 'greet', '--apply', run]).status, 1, 'the skill changed since that run');
});
test('improve saves on «y» and not on «n»', () => {
  const yes = labLib(); assert.equal(yes.cli(['improve', 'greet'], 'y\n').status, 0); assert.match(yes.read(), /HELLO/);
  const no = labLib(); assert.equal(no.cli(['improve', 'greet'], 'n\n').status, 0); assert.doesNotMatch(no.read(), /HELLO/);
});
test('numeric options without a value are rejected', () => {
  assert.equal(labLib().cli(['eval', 'greet', '--target']).status, 1);
});

test('the bundle lists files in the same order on every system', () => {
  const root = fs.mkdtempSync(path.join(dir, 'order-'));
  fs.mkdirSync(path.join(root, 'skills/s/scripts'), { recursive: true }); fs.writeFileSync(path.join(root, 'ai-center.json'), '{}');
  // Reversed readdir: what another file system could return
  const shim = path.join(root, 'shim.cjs');
  fs.writeFileSync(shim, "const fs = require('fs'); const real = fs.readdirSync; fs.readdirSync = (...a) => real(...a).reverse();");
  fs.writeFileSync(path.join(root, 'skills/s/SKILL.md'), '---\nname: s\ndescription: Skill used to check the order\n---\nHi\n');
  for (const n of ['b', 'c', 'a']) fs.writeFileSync(path.join(root, 'skills/s/scripts', n + '.sh'), 'echo ' + n);
  const bundle = (...node) => {
    const r = spawnSync(process.execPath, [...node, CLI, 'bundle', '--lib', root], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
    return fs.readFileSync(path.join(root, 'library.bundle.js'), 'utf8').replace(/.*generatedAt.*/, '');
  };
  assert.equal(bundle(), bundle('--require', shim));
});
test('--read-only: no edits or commands, remembered by resume, and stronger than AIC_CLAUDE_ARGS', () => {
  const fake = path.join(dir, 'args.mjs');
  fs.writeFileSync(fake, `#!${process.execPath}\nconsole.log(JSON.stringify({ type: 'result', result: 'ARGS=' + process.argv.slice(2).join(' ') }));\n`);
  fs.chmodSync(fake, 0o755);
  const runs = path.join(dir, 'runs-ro');
  const aic = (...a) => spawnSync(process.execPath, [CLI, ...a, '--lib', path.join(dir, 'library'), '--runs', runs, '--claude-bin', fake], { encoding: 'utf8', input: '', timeout: 30000, env: { ...process.env, AIC_CLAUDE_ARGS: '--allowedTools Bash' } });
  const folder = () => path.join(runs, fs.readdirSync(runs)[0]);
  const steps = () => JSON.parse(fs.readFileSync(path.join(folder(), 'run.json'), 'utf8')).steps.filter((s) => /ARGS=/.test(s.output || '')).map((s) => s.output);
  assert.equal(aic('run', 'review', '--provider', 'claude-code', '--cwd', dir, '--read-only', '--input', 'topic=x').status, 2);
  const r = aic('resume', folder(), '--approve');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(steps().length >= 1);
  steps().forEach((s) => { assert.match(s, /--permission-mode dontAsk/); assert.match(s, /This run is read-only/); assert.doesNotMatch(s, /acceptEdits|allowedTools|can use your tools/); });
});
