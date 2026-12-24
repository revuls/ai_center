/**
 * AI Center · runs waiting for a person. A run that stops leaves pending.json in its folder; this module lists those
 * folders, locks them while they continue and starts the continuation. Used by `aic resume` and the bridge of `serve`.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** Written aside and renamed, so that a killed process never leaves half a run.json. */
export function writeJson(file, data) { fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file + '.tmp', file); }

export function createReviews({ root, runsDir, schedules }) {
  const CLI = path.join(root, 'cli', 'aic.mjs');
  const markOf = (dir) => path.join(dir, 'pending.json');
  const lockOf = (dir) => path.join(dir, 'resume.lock');
  /** Identifies one stop of one run, so that an old page cannot approve a later review. */
  const mark = (dir, m) => writeJson(markOf(dir), m);
  const clear = (dir) => fs.rmSync(markOf(dir), { force: true });
  const pending = (dir) => readJson(markOf(dir));
  const keyOf = (dir) => path.relative(runsDir, dir).split(path.sep).join('/');
  const KEY = /^(schedules\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([\dTZ-]+)\/)?[A-Za-z0-9][A-Za-z0-9_-]*$/;
  function dirOf(key) {
    if (!KEY.test(String(key))) throw new Error('Invalid run');
    const dir = path.join(runsDir, ...String(key).split('/'));
    if (!fs.existsSync(dir)) throw new Error('Run not found: ' + key);
    return dir;
  }
  /** { id, runId } when the folder belongs to a schedule. */
  function scheduleOf(dir) { const m = keyOf(dir).match(KEY); return m && m[1] ? { id: m[2], runId: m[3] } : null; }

  function lock(dir) {
    const write = () => fs.writeFileSync(lockOf(dir), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }), { flag: 'wx' });
    try { write(); } catch (e) {
      if (running(dir)) throw new Error('This run is already continuing');
      fs.rmSync(lockOf(dir), { force: true }); write();
    }
    process.on('exit', () => fs.rmSync(lockOf(dir), { force: true }));
  }
  function running(dir) { const l = readJson(lockOf(dir)); return l && alive(l.pid) ? l.startedAt : null; }

  const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(d, e.name)); } catch (e) { return []; } };
  function list() {
    const folders = [...dirs(runsDir).filter((d) => path.basename(d) !== 'schedules'), ...dirs(path.join(runsDir, 'schedules')).flatMap(dirs).flatMap(dirs)];
    return folders.filter((d) => fs.existsSync(markOf(d)) && KEY.test(keyOf(d))).map((d) => {
      const s = scheduleOf(d);
      return Object.assign({}, pending(d), { key: keyOf(d), schedule: s && s.id, running: running(d) });
    }).filter((p) => p.at).sort((a, b) => String(b.since).localeCompare(String(a.since)));
  }
  function get(key) {
    const dir = dirOf(key); const p = pending(dir);
    if (!p) throw new Error('This run is no longer waiting');
    const text = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    const run = p.kind === 'skill' ? null : readJson(path.join(dir, 'run.json'));
    const stopped = run && run.steps[run.steps.length - 1];
    const files = {}; ((run && run.steps) || []).forEach((s) => (s.files || []).forEach((f) => { files[f.path] = f.content; }));
    return Object.assign({}, p, {
      key, folder: dir, running: running(dir), content: p.kind === 'skill' ? text(path.join(dir, 'REPORT.md')) : (stopped && (stopped.context || stopped.output)) || '',
      cwd: (run && run.settings && run.settings.cwd) || '', files: Object.keys(files).sort().map((f) => ({ path: f, content: files[f] })),
      log: text(path.join(dir, 'resume.log')).replace(/\x1b\[\d*m/g, '').slice(-6000) // eslint-disable-line no-control-regex
    });
  }
  /** Flags of `aic resume` for a decision; throws when it does not answer what the run is asking. */
  function decisionArgs(p, d) {
    const notes = String(d.notes || '').trim().slice(0, 20000);
    if (d.at !== p.at) throw new Error('This run has moved on since you opened it: open it again');
    const a = ['--at=' + p.at];
    if (d.action === 'approve' && (p.kind === 'human' || p.kind === 'skill')) { a.push('--approve'); if (notes) a.push('--comment=' + notes); }
    else if (d.action === 'changes' && p.kind === 'human') { if (!notes) throw new Error('Say what needs to change'); a.push('--changes=' + notes); }
    else if (d.action === 'option' && p.kind === 'choose') { if (!p.options.includes(d.option)) throw new Error('Unknown option'); a.push('--option=' + d.option); }
    else if (!(d.action === 'retry' && p.kind === 'error')) throw new Error('That answer does not fit this run');
    return a;
  }
  /** From the app: checks the decision and continues the run in the background. */
  function decide(key, d, { libDir, extra = [] }) {
    const dir = dirOf(key); const p = pending(dir);
    if (!p) throw new Error('This run is no longer waiting');
    if (running(dir)) throw new Error('This run is already continuing');
    if (p.kind !== 'skill') {
      const run = readJson(path.join(dir, 'run.json'));
      if (!run || !run.settings || run.settings.provider === 'manual') throw new Error(`This run needs a terminal: node cli/aic.mjs resume "${dir}"`);
    }
    const s = scheduleOf(dir);
    if (s && schedules.running(s.id)) throw new Error('This schedule is running now: try again when it finishes');
    if (d.action === 'discard') { if (d.at !== p.at) throw new Error('This run has moved on since you opened it: open it again'); discard(dir); return; }
    const args = [CLI, 'resume', dir, ...decisionArgs(p, d), '--lib=' + libDir, '--runs=' + runsDir, ...extra];
    const fd = fs.openSync(path.join(dir, 'resume.log'), 'w');
    spawn(process.execPath, args, { cwd: root, detached: true, stdio: ['ignore', fd, fd] }).unref();
    fs.closeSync(fd);
  }
  /** Takes it off the list. The folder stays as it is. */
  function discard(dir) {
    clear(dir);
    const s = scheduleOf(dir); if (s) schedules.setStatus(s.id, s.runId, 'discarded');
  }
  return { runsDir, list, get, decide, discard, mark, clear, pending, lock, running, scheduleOf, keyOf };
}
