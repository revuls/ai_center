/**
 * AI Center · scheduled runs: stores library/schedules/<id>.schedule.json, turns them on in launchd (macOS)
 * and runs them. Used by the CLI (aic schedule …) and by the bridge of `serve`.
 */
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const D = createRequire(import.meta.url)('../assets/js/schedule.js');
/** Variables of this shell that the engines need; launchd starts with almost none. API keys are left out on purpose. */
const PASS_ENV = ['PATH', 'LANG', 'AIC_CLAUDE_BIN', 'AIC_CLAUDE_ARGS', 'AIC_COPILOT_BIN', 'AIC_COPILOT_ARGS', 'AIC_CODEX_BIN', 'AIC_CODEX_ARGS', 'OLLAMA_BASE_URL'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

export function createSchedules({ root, libDir, runsDir, loadLib }) {
  const CLI = path.join(root, 'cli', 'aic.mjs');
  const dir = path.join(libDir, 'schedules');
  const base = path.join(runsDir, 'schedules');
  const launchd = (process.env.AIC_SCHEDULER || (process.platform === 'darwin' ? 'launchd' : 'none')) === 'launchd';
  const launchctl = (...a) => spawnSync(process.env.AIC_LAUNCHCTL || '/bin/launchctl', a, { encoding: 'utf8' });
  const agentsDir = process.env.AIC_LAUNCH_AGENTS || path.join(os.homedir(), 'Library', 'LaunchAgents');
  const domain = 'gui/' + (process.getuid ? process.getuid() : 0);
  // Two copies of AI Center on the same machine must not share jobs
  const space = createHash('sha256').update(libDir).digest('hex').slice(0, 8);

  const check = (id) => { if (!D.validId(id)) throw new Error('Invalid schedule id: use lowercase letters, numbers and hyphens'); return id; };
  const fileOf = (id) => path.join(dir, check(id) + '.schedule.json');
  const runsOf = (id) => path.join(base, check(id));
  const labelOf = (id) => `com.ai-center.${space}.${check(id)}`;
  const plistOf = (id) => path.join(agentsDir, labelOf(id) + '.plist');
  const exists = (id) => fs.existsSync(fileOf(id));
  const hashOf = (id) => createHash('sha256').update(fs.readFileSync(fileOf(id))).digest('hex').slice(0, 16);
  function read(id) {
    if (!exists(id)) throw new Error('Schedule not found: ' + id);
    const raw = readJson(fileOf(id));
    if (!raw) throw new Error(`${fileOf(id)} is not valid JSON`);
    return D.normalize(raw);
  }
  const ids = () => fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => f.match(/^(.+)\.schedule\.json$/)).filter((m) => m && D.validId(m[1])).map((m) => m[1]).sort() : [];

  function problems(id, o) {
    const issues = D.validate(loadLib(), id, o);
    const cwd = o.cwd && path.resolve(root, o.cwd);
    if (cwd && !(fs.existsSync(cwd) && fs.statSync(cwd).isDirectory())) issues.push({ level: 'error', msg: 'Working folder not found: ' + cwd });
    if (D.NEEDS_KEY.includes(o.provider)) issues.push({ level: 'error', msg: `«${o.provider}» needs an API key, and scheduled runs do not have the variables of your terminal. Use claude-code, copilot, codex or ollama.` });
    return issues;
  }
  const assertValid = (id, o) => { const e = problems(id, o).filter((i) => i.level === 'error'); if (e.length) throw new Error(e.map((x) => x.msg).join('\n  ')); };

  /** off · on · changed (the file is not the one that was turned on) · broken (the Node it uses is gone). */
  function state(id) {
    if (!fs.existsSync(plistOf(id))) return 'off';
    const text = fs.readFileSync(plistOf(id), 'utf8');
    const node = (text.match(/<array>\s*<string>([^<]*)<\/string>/) || [])[1];
    if (node && !fs.existsSync(node.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'))) return 'broken';
    return text.includes(`--hash=${hashOf(id)}<`) ? 'on' : 'changed';
  }
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const lockOf = (id) => path.join(runsOf(id), 'lock.json');
  function running(id) {
    const l = readJson(lockOf(id));
    return l && alive(l.pid) && Date.now() < l.until ? l : null;
  }
  function history(id, max) {
    const f = path.join(runsOf(id), 'history.jsonl');
    if (!fs.existsSync(f)) return [];
    const list = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
    // A run that continued after a review has one line per stop: the last one tells how it is now
    const runs = Array.from(list.reduce((m, e) => m.set(e.id, e), new Map()).values());
    return max ? runs.slice(-max) : runs;
  }
  function info(id) {
    let schedule; try { schedule = read(id); } catch (e) { return { id, error: e.message, state: 'off', history: [] }; }
    const st = state(id); let next = null; let error = '';
    try { next = D.nextRun(schedule.cron); } catch (e) { error = e.message; }
    const r = running(id);
    return { id, schedule, state: st, next: st === 'on' && next ? next.toISOString() : null, running: r ? r.startedAt : null, history: history(id, 10).reverse(), issues: problems(id, schedule), error };
  }
  const list = () => ids().map(info);

  function save(id, raw, { overwrite = false } = {}) {
    const o = D.normalize(raw);
    if (exists(id) && !overwrite) throw new Error(`The schedule «${id}» already exists`);
    assertValid(id, o);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fileOf(id), JSON.stringify(o, null, 2) + '\n');
    return o;
  }
  const execArgs = (id) => [CLI, 'schedule', 'exec', id, '--hash=' + hashOf(id), '--lib=' + libDir, '--runs=' + runsDir];
  const crontabLine = (id) => { const q = (s) => `'${s.replace(/'/g, `'\\''`)}'`; return `${read(id).cron} ${[process.execPath, ...execArgs(id)].map(q).join(' ')}`; };
  async function off(id) {
    launchctl('bootout', `${domain}/${labelOf(id)}`); // fails when it is not loaded: fine
    if (fs.existsSync(plistOf(id))) fs.rmSync(plistOf(id));
  }
  async function on(id) {
    const o = read(id); assertValid(id, o);
    if (!launchd) throw new Error('Turning schedules on needs macOS. Here, add this line with crontab -e:\n  ' + crontabLine(id));
    await off(id);
    fs.mkdirSync(agentsDir, { recursive: true }); fs.mkdirSync(runsOf(id), { recursive: true });
    const env = {}; PASS_ENV.forEach((k) => { if (process.env[k]) env[k] = process.env[k]; });
    fs.writeFileSync(plistOf(id), D.plist({ label: labelOf(id), args: [process.execPath, ...execArgs(id)], cwd: root, env, log: path.join(runsOf(id), 'launchd.log'), cron: o.cron }), { mode: 0o600 });
    let r;
    for (let i = 0; i < 10; i++) { // bootout finishes in the background: the first tries may be refused
      r = launchctl('bootstrap', domain, plistOf(id));
      if (r.status === 0) return;
      await sleep(300);
    }
    fs.rmSync(plistOf(id), { force: true });
    throw new Error('launchd did not accept the schedule: ' + String(r.stderr || r.error || r.status).trim());
  }
  async function remove(id) { if (!exists(id)) throw new Error('Schedule not found: ' + id); await off(id); fs.rmSync(fileOf(id)); }

  function notify(o, entry) {
    if (process.env.AIC_NO_NOTIFY || process.platform !== 'darwin' || o.notify === 'never' || (o.notify === 'problems' && entry.status === 'completed')) return;
    const text = { completed: 'Completed', 'pending-review': 'Waiting for your review', failed: 'Failed', timeout: 'Stopped: time limit reached', skipped: 'Skipped: the previous run is still going', changed: 'Not run: the schedule changed. Review it and turn it on again', invalid: 'Not run: ' + entry.detail }[entry.status];
    if (!text) return;
    spawnSync('/usr/bin/osascript', ['-e', 'on run a', '-e', 'display notification (item 2 of a) with title (item 1 of a)', '-e', 'end run', 'AI Center · ' + o.name, text], { timeout: 10000 });
  }
  /** Runs a schedule now and records the result. hash: refuse to run a file that is not the one turned on. */
  async function exec(id, { hash } = {}) {
    const startedAt = new Date().toISOString(); const runId = startedAt.replace(/[:.]/g, '-');
    let o = { name: id, notify: 'always' };
    const record = (status, extra) => append(id, o, Object.assign({ id: runId, startedAt, finishedAt: new Date().toISOString(), status }, extra));
    try {
      if (hash && exists(id) && hash !== hashOf(id)) return record('changed');
      o = read(id); if (!o.name) o.name = id;
      assertValid(id, o);
    } catch (e) { return record('invalid', { detail: e.message }); }

    const r = await launch(id, o, runId, startedAt, D.commandArgs(o).concat('--runs=' + path.join(runsOf(id), runId)));
    return r ? record(r.status, { exitCode: r.exitCode }) : record('skipped');
  }
  function append(id, o, entry) {
    fs.mkdirSync(runsOf(id), { recursive: true });
    fs.appendFileSync(path.join(runsOf(id), 'history.jsonl'), JSON.stringify(entry) + '\n');
    notify(o, entry);
    return entry;
  }
  function setStatus(id, runId, status, extra) {
    const last = history(id).find((e) => e.id === runId);
    let o; try { o = read(id); } catch (e) { o = { name: id, notify: 'never' }; } // the schedule may be deleted by now
    return append(id, o, Object.assign({}, last || { id: runId, startedAt: new Date().toISOString() }, { finishedAt: new Date().toISOString(), status }, extra));
  }
  /** Continues a run that stopped at a review, under the same lock and time limit as its schedule. */
  async function continueRun(id, runId, args, { interactive } = {}) {
    let o; try { o = read(id); } catch (e) { o = { maxMinutes: 120 }; }
    const r = await launch(id, o, runId, new Date().toISOString(), args.concat('--runs=' + runsDir), { interactive, append: true });
    if (!r) throw new Error('This schedule is running now: try again when it finishes');
    setStatus(id, runId, r.status, { exitCode: r.exitCode });
    return r;
  }
  /** Runs cli/aic.mjs with the lock of the schedule. Null when another run holds it. */
  async function launch(id, o, runId, startedAt, args, { interactive = false, append: more = false } = {}) {
    const limit = o.maxMinutes * 60000;
    fs.mkdirSync(runsOf(id), { recursive: true });
    const lock = () => fs.writeFileSync(lockOf(id), JSON.stringify({ pid: process.pid, runId, startedAt, until: Date.now() + limit + 60000 }), { flag: 'wx' });
    try { lock(); } catch (e) {
      if (running(id)) return null;
      fs.rmSync(lockOf(id), { force: true });
      try { lock(); } catch (e2) { return null; }
    }
    const out = path.join(runsOf(id), runId); let child; let timer; let status = 'failed'; let code = null;
    // The agent CLI is a grandchild: stop the whole group
    const group = !interactive && process.platform !== 'win32'; // a group of its own could not read the terminal
    const kill = (sig) => { try { process.kill(group ? -child.pid : child.pid, sig); } catch (e) { /* already gone */ } };
    const onSignal = () => { kill('SIGTERM'); };
    try {
      fs.mkdirSync(out, { recursive: true });
      const fd = interactive ? null : fs.openSync(path.join(out, 'output.log'), more ? 'a' : 'w');
      process.on('SIGTERM', onSignal); process.on('SIGINT', onSignal);
      child = spawn(process.execPath, [CLI, ...args, '--lib=' + libDir], { cwd: root, stdio: interactive ? 'inherit' : ['ignore', fd, fd], detached: group });
      let timedOut = false;
      timer = setTimeout(() => { timedOut = true; kill('SIGTERM'); setTimeout(() => kill('SIGKILL'), 5000).unref(); }, limit);
      code = await new Promise((resolve) => { child.on('error', () => resolve(1)); child.on('close', resolve); });
      if (fd !== null) fs.closeSync(fd);
      status = timedOut ? 'timeout' : code === 0 ? 'completed' : code === 2 ? 'pending-review' : 'failed';
    } finally {
      clearTimeout(timer); process.off('SIGTERM', onSignal); process.off('SIGINT', onSignal);
      fs.rmSync(lockOf(id), { force: true });
    }
    return { status, exitCode: code };
  }
  /** Starts it in the background: through launchd when it is on, so it runs exactly as it will at its time. */
  function runNow(id) {
    read(id);
    if (running(id)) throw new Error('It is already running');
    if (launchd && state(id) === 'on') {
      const r = launchctl('kickstart', `${domain}/${labelOf(id)}`);
      if (r.status === 0) return;
    }
    fs.mkdirSync(runsOf(id), { recursive: true });
    spawn(process.execPath, execArgs(id), { cwd: root, detached: true, stdio: 'ignore' }).unref();
  }
  const runDir = (id, runId) => {
    if (!/^[\dTZ-]+$/.test(String(runId))) throw new Error('Invalid run');
    return path.join(runsOf(id), runId);
  };
  /** Output and report of one run. */
  function result(id, runId) {
    const d = runDir(id, runId);
    if (!fs.existsSync(d)) return { log: '', report: '', folder: d };
    const inner = fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(d, e.name)).pop();
    const text = (f) => f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    // eslint-disable-next-line no-control-regex
    return { log: text(path.join(d, 'output.log')).replace(/\x1b\[\d*m/g, '').slice(-60000), report: text(inner && path.join(inner, 'REPORT.md')), folder: inner || d };
  }
  return { launchd, continueRun, setStatus, exists, read, list, info, save, on, off, remove, exec, runNow, history, result, running, problems, crontabLine, fileOf };
}
