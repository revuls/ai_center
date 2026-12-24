import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const D = createRequire(import.meta.url)('../assets/js/schedule.js');
const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../cli/aic.mjs');
const at = (...a) => new Date(...a);
const next = (cron, from) => D.nextRun(cron, from)?.getTime();

test('parseCron accepts lists, ranges, steps, names and macros', () => {
  assert.deepEqual(D.parseCron('*/15 9-17/4 1,15 jan mon-fri'), { minute: [0, 15, 30, 45], hour: [9, 13, 17], day: [1, 15], month: [1], weekday: [1, 2, 3, 4, 5] });
  assert.deepEqual(D.parseCron('0 0 * * 7').weekday, [0]);
  assert.deepEqual(D.parseCron('@daily'), D.parseCron('0 0 * * *'));
});
test('parseCron rejects mistakes', () => {
  for (const x of ['', '* * * *', '60 * * * *', '0 24 * * *', '0 0 0 * *', '*/0 * * * *', '5-1 * * * *', 'a * * * *', '1-2-3 * * * *', '0 9 * * 8']) assert.throws(() => D.parseCron(x), undefined, x);
});
test('nextRun', () => {
  assert.equal(next('0 9 * * 1-5', at(2026, 11, 24, 10, 0)), at(2026, 11, 25, 9, 0).getTime()); // Thursday → Friday
  assert.equal(next('0 9 * * 1-5', at(2026, 11, 25, 9, 0)), at(2026, 11, 28, 9, 0).getTime()); // Friday at 9:00 → Monday
  assert.equal(next('0 0 13 * 5', at(2026, 11, 1)), at(2026, 11, 4).getTime()); // day OR weekday
  assert.equal(next('0 0 29 2 *', at(2026, 11, 1)), at(2028, 1, 29).getTime());
  assert.equal(D.nextRun('0 0 30 2 *', at(2026, 0, 1)), null);
});
test('launchdIntervals', () => {
  assert.deepEqual(D.launchdIntervals('30 9 * * 1,2'), [{ Weekday: 1, Hour: 9, Minute: 30 }, { Weekday: 2, Hour: 9, Minute: 30 }]);
  assert.deepEqual(D.launchdIntervals('0 0 1 * 1'), [{ Day: 1, Hour: 0, Minute: 0 }, { Weekday: 1, Hour: 0, Minute: 0 }]);
  assert.throws(() => D.launchdIntervals('1-59 1-23 1-31 * *'), /too detailed/);
});
test('describeCron', () => {
  assert.equal(D.describeCron('0 9 * * 1-5'), 'Monday to Friday at 09:00');
  assert.equal(D.describeCron('5 * * * *'), 'Every day every hour at :05');
});
test('commandArgs cannot be turned into other options; ids cannot leave the folder', () => {
  assert.deepEqual(D.commandArgs({ workflow: 'w', inputs: { a: '--auto-approve' }, provider: 'codex' }), ['run', 'w', '--input=a=--auto-approve', '--provider=codex']);
  for (const x of ['../x', 'a/b', '', 'A', '-a', 'a--b']) assert.equal(D.validId(x), false, x);
});

/* ---------- CLI with a fake launchctl ---------- */
const roots = [];
after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));
function sandbox({ human = false, delay = 0 } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aic-sched-')); roots.push(root);
  const write = (rel, text, mode) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); if (mode) fs.chmodSync(f, mode); return f; };
  write('library/ai-center.json', '{}');
  write('library/workflows/daily.workflow.json', JSON.stringify({ name: 'Daily', description: 'Daily summary of the project', inputs: [{ name: 'topic', required: true }],
    nodes: [{ id: 's', type: 'start' }, { id: 'a', type: 'step', title: 'A', instructions: '{{topic}}' }, ...(human ? [{ id: 'h', type: 'human', title: 'Review' }] : []), { id: 'e', type: 'end' }],
    edges: human ? [{ id: '1', from: 's', to: 'a' }, { id: '2', from: 'a', to: 'h' }, { id: '3', from: 'h', to: 'e' }] : [{ id: '1', from: 's', to: 'a' }, { id: '2', from: 'a', to: 'e' }] }));
  write('bin/claude', `#!${process.execPath}\nsetTimeout(() => console.log(JSON.stringify({ type: 'result', result: 'ok' })), ${delay});\n`, 0o755);
  const launchctl = write('bin/launchctl', `#!${process.execPath}\nconst fs = require('fs'); const f = ${JSON.stringify(path.join(root, 'loaded.json'))};\nconst l = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : []; const [op, a, b] = process.argv.slice(2);\nconst save = (x) => fs.writeFileSync(f, JSON.stringify(x));\nif (op === 'bootstrap') save([...l, require('path').basename(b, '.plist')]);\nelse { const n = a.split('/').pop(); if (!l.includes(n)) process.exit(3); if (op === 'bootout') save(l.filter((x) => x !== n)); }\n`, 0o755);
  const env = Object.assign({}, process.env, { PATH: path.join(root, 'bin') + path.delimiter + process.env.PATH, AIC_LAUNCHCTL: launchctl, AIC_LAUNCH_AGENTS: path.join(root, 'agents'), AIC_SCHEDULER: 'launchd', AIC_NO_NOTIFY: '1' });
  const args = (a) => [CLI, 'schedule', ...a, '--lib', path.join(root, 'library'), '--runs', path.join(root, 'runs')];
  const cli = (...a) => { const r = spawnSync(process.execPath, args(a), { env, encoding: 'utf8', timeout: 60000, input: '' }); return { code: r.status, out: r.stdout + r.stderr }; };
  const add = (...a) => cli('add', 'morning', '--workflow', 'daily', '--cron', '0 9 * * 1-5', '--input', 'topic=x', '--cwd', root, ...a);
  const history = () => fs.readFileSync(path.join(root, 'runs/schedules/morning/history.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const plist = () => { const d = path.join(root, 'agents'); const f = fs.existsSync(d) && fs.readdirSync(d)[0]; return f ? fs.readFileSync(path.join(d, f), 'utf8') : null; };
  return { root, env, args, cli, add, history, plist, file: path.join(root, 'library/schedules/morning.schedule.json') };
}
const execArgs = (p) => [...p.matchAll(/<string>([^<]*)<\/string>/g)].map((m) => m[1]);

test('add saves the file and turns it on; off and delete undo each part', () => {
  const T = sandbox();
  const r = T.add(); assert.equal(r.code, 0, r.out);
  assert.equal(JSON.parse(fs.readFileSync(T.file)).cron, '0 9 * * 1-5');
  assert.match(T.plist(), /<key>Weekday<\/key><integer>5<\/integer>/);
  assert.match(T.cli('list').out, /morning.*on/s);
  assert.equal(T.add().code, 1, 'an existing schedule is not overwritten');
  assert.equal(T.cli('off', 'morning').code, 0); assert.equal(T.plist(), null); assert.ok(fs.existsSync(T.file));
  assert.equal(T.cli('delete', 'morning').code, 0); assert.equal(fs.existsSync(T.file), false);
});
test('invalid schedules are not saved', () => {
  const T = sandbox();
  assert.equal(T.cli('add', 'morning', '--workflow', 'daily', '--cron', '0 9 * * *').code, 1); // missing input
  assert.equal(T.add('--provider', 'anthropic').code, 1); // launchd has no API key
  assert.equal(T.cli('add', '../x', '--workflow', 'daily', '--cron', '@daily', '--input', 'topic=x').code, 1);
  assert.equal(fs.existsSync(path.join(T.root, 'library/schedules')), false);
});
test('exec runs the workflow and records it', () => {
  const T = sandbox(); T.add();
  const r = T.cli('run', 'morning', '--wait'); assert.equal(r.code, 0, r.out);
  const [h] = T.history(); assert.equal(h.status, 'completed');
  assert.match(fs.readFileSync(path.join(T.root, 'runs/schedules/morning', h.id, 'output.log'), 'utf8'), /Completed/);
});
test('a human review leaves the scheduled run pending', () => {
  const T = sandbox({ human: true }); T.add(); T.cli('run', 'morning', '--wait');
  assert.equal(T.history()[0].status, 'pending-review');
});
test('a schedule edited after it was turned on does not run until someone turns it on again', () => {
  const T = sandbox(); T.add();
  const args = execArgs(T.plist()); const exec = args.slice(args.indexOf('exec') - 2, args.findIndex((x) => x.startsWith('--runs=')) + 1);
  const o = JSON.parse(fs.readFileSync(T.file)); o.autoApprove = true; fs.writeFileSync(T.file, JSON.stringify(o));
  spawnSync(process.execPath, exec, { env: T.env, encoding: 'utf8' });
  assert.equal(T.history()[0].status, 'changed');
  assert.match(T.cli('list').out, /changed/);
  assert.equal(T.cli('on', 'morning').code, 0);
  const again = execArgs(T.plist()); spawnSync(process.execPath, again.slice(again.indexOf('exec') - 2, again.findIndex((x) => x.startsWith('--runs=')) + 1), { env: T.env });
  assert.equal(T.history()[1].status, 'completed');
});
test('two runs of the same schedule never overlap', async () => {
  const T = sandbox({ delay: 2500 }); T.add();
  const first = spawn(process.execPath, T.args(['run', 'morning', '--wait']), { env: T.env, stdio: 'ignore' });
  const done = new Promise((r) => first.on('close', r));
  const lock = path.join(T.root, 'runs/schedules/morning/lock.json');
  for (let i = 0; i < 50 && !fs.existsSync(lock); i++) await new Promise((r) => setTimeout(r, 50));
  T.cli('run', 'morning', '--wait'); await done;
  assert.deepEqual(T.history().map((h) => h.status), ['skipped', 'completed']);
  assert.equal(fs.existsSync(lock), false);
});
test('a lock left by a dead process does not block the next run', () => {
  const T = sandbox(); T.add();
  const d = path.join(T.root, 'runs/schedules/morning'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'lock.json'), JSON.stringify({ pid: 99999999, until: Date.now() + 1e6 }));
  T.cli('run', 'morning', '--wait'); assert.equal(T.history()[0].status, 'completed');
});
