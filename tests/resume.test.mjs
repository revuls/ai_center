import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../cli/aic.mjs');
const roots = []; const servers = [];
after(() => { servers.forEach((s) => s.kill()); roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })); });
const until = async (f) => { for (let i = 0; i < 200; i++) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('timed out waiting'); };

function sandbox({ delay = 0 } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aic-resume-'))); roots.push(root);
  const write = (rel, text, mode) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); if (mode) fs.chmodSync(f, mode); return f; };
  write('library/ai-center.json', '{}'); fs.mkdirSync(path.join(root, 'work'));
  const wfFile = write('library/workflows/two.workflow.json', JSON.stringify({ name: 'Two reviews', description: 'Two steps, each with a review', inputs: [{ name: 'topic', required: true }],
    nodes: [{ id: 's', type: 'start' }, { id: 'a', type: 'step', title: 'Draft', instructions: 'Draft {{topic}}' }, { id: 'h', type: 'human', title: 'Review draft' }, { id: 'b', type: 'step', title: 'Publish', instructions: 'Publish' }, { id: 'h2', type: 'human', title: 'Final review' }, { id: 'e', type: 'end' }],
    edges: [['s', 'a'], ['a', 'h'], ['h', 'b', 'approved'], ['h', 'a', 'changes'], ['b', 'h2'], ['h2', 'e']].map(([from, to, label], i) => ({ id: 'x' + i, from, to, label })) }));
  // Fake AI: records its folder and model; fails while the file «fail» exists
  write('bin/claude', `#!${process.execPath}\nconst fs = require('fs');\nfs.appendFileSync(${JSON.stringify(path.join(root, 'calls.log'))}, JSON.stringify({ cwd: process.cwd(), model: process.argv[process.argv.indexOf('--model') + 1], changes: process.argv.join(' ').includes('Shorter') || fs.readFileSync(0, 'utf8').includes('Shorter') }) + '\\n');\nif (fs.existsSync(${JSON.stringify(path.join(root, 'fail'))})) { console.error('rate limit'); process.exit(1); }\nsetTimeout(() => console.log(JSON.stringify({ type: 'result', result: 'ok' })), ${delay});\n`, 0o755);
  const env = Object.assign({}, process.env, { PATH: path.join(root, 'bin') + path.delimiter + process.env.PATH, AIC_SCHEDULER: 'none', AIC_NO_NOTIFY: '1' });
  const base = ['--lib', path.join(root, 'library'), '--runs', path.join(root, 'runs')];
  const cli = (...a) => { const r = spawnSync(process.execPath, [CLI, ...a, ...base], { env, encoding: 'utf8', timeout: 60000, input: '' }); return { code: r.status, out: r.stdout + r.stderr }; };
  const start = () => { const r = cli('run', 'two', '--input', 'topic=x', '--provider', 'claude-code', '--model', 'haiku', '--cwd', path.join(root, 'work')); assert.equal(r.code, 2, r.out); return path.join(root, 'runs', fs.readdirSync(path.join(root, 'runs')).find((d) => d.endsWith('-two'))); };
  const calls = () => fs.readFileSync(path.join(root, 'calls.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const json = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8'));
  return { root, env, base, cli, start, calls, json, wfFile };
}

test('each --approve answers one review and keeps the settings of the run', () => {
  const T = sandbox(); const dir = T.start();
  assert.match(T.cli('resume').out, /Review draft/);
  let r = T.cli('resume', dir, '--approve', '--comment', 'good'); assert.equal(r.code, 2, r.out);
  assert.equal(T.json(dir).pending.title, 'Final review');
  r = T.cli('resume', '--approve', dir); assert.equal(r.code, 0, r.out);
  assert.equal(T.json(dir).status, 'completed'); assert.equal(fs.existsSync(path.join(dir, 'pending.json')), false);
  assert.deepEqual(T.calls(), [1, 2].map(() => ({ cwd: path.join(T.root, 'work'), model: 'haiku', changes: false })));
  assert.match(T.cli('resume').out, /Nothing is waiting/);
  assert.equal(T.cli('resume', dir, '--approve').code, 1, 'a finished run cannot be approved');
  assert.match(fs.readFileSync(path.join(dir, 'activity.log'), 'utf8'), /Run started[\s\S]*Run resumed/);
});
test('without an answer it keeps waiting; --changes repeats the step with the comment', () => {
  const T = sandbox(); const dir = T.start();
  assert.equal(T.cli('resume', dir).code, 2); assert.equal(T.calls().length, 1);
  assert.equal(T.cli('resume', dir, '--changes', 'Shorter').code, 2);
  assert.equal(T.calls().at(-1).changes, true); assert.equal(T.json(dir).pending.title, 'Review draft');
});
test('an error after approving can be retried without approving again', () => {
  const T = sandbox(); const dir = T.start(); fs.writeFileSync(path.join(T.root, 'fail'), '');
  assert.equal(T.cli('resume', dir, '--approve').code, 1); assert.match(T.cli('resume').out, /Publish.*error/s);
  fs.rmSync(path.join(T.root, 'fail'));
  assert.equal(T.cli('resume', dir).code, 2); assert.equal(T.json(dir).pending.title, 'Final review');
});
test('a changed workflow is refused and --discard takes the run off the list', () => {
  const T = sandbox(); const dir = T.start();
  const wf = JSON.parse(fs.readFileSync(T.wfFile)); wf.edges[5].label = 'approved'; fs.writeFileSync(T.wfFile, JSON.stringify(wf));
  const r = T.cli('resume', dir, '--approve'); assert.equal(r.code, 1); assert.match(r.out, /changed/);
  assert.equal(T.cli('resume', dir, '--discard').code, 0); assert.match(T.cli('resume').out, /Nothing is waiting/);
});
test('the bridge answers scheduled and manual runs, once, and only the review it showed', async () => {
  const T = sandbox({ delay: 600 }); T.start();
  T.cli('schedule', 'add', 'morning', '--workflow', 'two', '--cron', '@daily', '--input', 'topic=x', '--cwd', path.join(T.root, 'work'));
  assert.equal(T.cli('schedule', 'run', 'morning', '--wait').code, 2);
  const inner = path.join(T.root, 'runs/schedules/morning'); const rid = fs.readdirSync(inner).find((d) => /^\d/.test(d));
  const folder = path.join(inner, rid, fs.readdirSync(path.join(inner, rid)).find((d) => d.endsWith('-two')));
  assert.equal(T.cli('resume', folder, '--changes', 'Shorter').code, 2); assert.equal(T.calls().at(-1).changes, true);
  const port = 20000 + Math.floor(Math.random() * 20000);
  servers.push(spawn(process.execPath, [CLI, 'serve', '--port', String(port), ...T.base], { env: T.env, stdio: 'ignore' }));
  const url = `http://localhost:${port}/api/reviews`;
  const get = async (key) => (await fetch(url + (key ? '?key=' + encodeURIComponent(key) : ''))).json();
  const post = async (body, headers) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }); return r.status; };
  await until(() => get().catch(() => null));
  const { items } = await get(); assert.equal(items.length, 2);
  const manual = items.find((i) => !i.schedule); const sched = items.find((i) => i.schedule === 'morning');
  const detail = await get(sched.key); assert.match(detail.content, /ok/); assert.equal(detail.cwd, path.join(T.root, 'work'));
  assert.equal(await post({ key: '../library', at: '1', action: 'approve' }), 400);
  assert.equal(await post({ key: sched.key, at: 'old', action: 'approve' }), 400);
  assert.equal(await post({ key: sched.key, at: sched.at, action: 'changes', notes: ' ' }), 400);
  assert.equal(await post({ key: sched.key, at: sched.at, action: 'approve' }, { origin: 'http://evil.test' }), 403);
  assert.equal(await post({ key: sched.key, at: sched.at, action: 'approve', notes: '--auto-approve' }), 200);
  await until(async () => (await get()).items.find((i) => i.key === sched.key)?.title === 'Final review');
  assert.equal(await post({ key: sched.key, at: sched.at, action: 'approve' }), 400, 'the old page cannot approve the next review');
  await until(async () => { const i = (await get()).items.find((x) => x.key === sched.key); return !i.running && await post({ key: i.key, at: i.at, action: 'approve' }) === 200; });
  const log = path.join(T.root, 'runs/schedules/morning/history.jsonl');
  await until(() => fs.readFileSync(log, 'utf8').trim().split('\n').at(-1).includes('"completed"'));
  assert.match(T.cli('schedule', 'list').out, /completed/);
  assert.equal(await post({ key: manual.key, at: manual.at, action: 'approve' }), 200);
  await until(async () => (await get()).items[0]?.title === 'Final review');
});
