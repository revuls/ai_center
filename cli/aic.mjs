#!/usr/bin/env node
/**
 * AI Center · CLI (Node 18+, no dependencies)
 * Uses the same core as the app (assets/js/core.js).
 *
 *   node cli/aic.mjs help
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import http from 'node:http';
import os from 'node:os';
import { createSchedules } from './schedules.mjs';
import { createReviews, writeJson } from './reviews.mjs';

const require = createRequire(import.meta.url);
const C = require('../assets/js/core.js');
const E = require('../assets/js/evals.js');
const D = require('../assets/js/schedule.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------------- arguments ---------------- */
const argv = process.argv.slice(2);
const flags = { input: [] };
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const [k, v] = a.slice(2).split(/=(.*)/s);
    const val = v !== undefined ? v : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true);
    if (k === 'input' || k === 'i') flags.input.push(val); else flags[k] = val;
  } else pos.push(a);
}
const cmd = pos.shift() || 'help';
const LIB_DIR = path.resolve(flags.lib || path.join(ROOT, 'library'));
const PROJECTS_DIR = path.join(path.dirname(LIB_DIR), 'projects'); // squads, next to the common library

const c = {
  b: (s) => `\x1b[1m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m`, g: (s) => `\x1b[32m${s}\x1b[0m`,
  y: (s) => `\x1b[33m${s}\x1b[0m`, r: (s) => `\x1b[31m${s}\x1b[0m`, m: (s) => `\x1b[35m${s}\x1b[0m`, cy: (s) => `\x1b[36m${s}\x1b[0m`
};
const die = (msg) => { console.error(c.r('✖ ' + msg)); process.exit(1); };

/* ---------------- files ---------------- */
/** Reads the library. Every file inside a skill folder is kept (text or binary); elsewhere only text files. */
function readTree(dir, prefix = '') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    if (name === '.DS_Store' || name === '.git' || name === 'node_modules' || (!prefix && name === 'library.bundle.js')) continue;
    if (name.startsWith('.') && !/^skills\/[^/]+\//.test(prefix)) continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    const rel = prefix + name;
    if (st.isDirectory()) { out.push(...readTree(full, rel + '/')); continue; }
    const inSkill = /^skills\/[^/]+\/./.test(rel) && !/^skills\/[^/]+\/SKILL\.md$/i.test(rel);
    if (inSkill) {
      if (st.size > C.RESOURCE_MAX_BYTES) { console.error(c.y(`⚠ skipped ${rel}: larger than ${C.RESOURCE_MAX_BYTES / 1024 / 1024} MB`)); continue; }
      out.push({ path: rel, content: C.contentFromBytes(fs.readFileSync(full)) });
    } else if (st.size < 768 * 1024 && (C.isTextFile(name) || /\.(mdc|ini|bat)$/i.test(name))) out.push({ path: rel, content: fs.readFileSync(full, 'utf8') });
  }
  return out;
}
const loadCommon = () => C.libraryFromFiles(readTree(LIB_DIR));
const projectIds = () => (fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort() : []);
const readProject = (id) => C.projectFromFiles(id, readTree(path.join(PROJECTS_DIR, id)));
const allProjects = () => projectIds().map(readProject);
/** Writes projects/<id>/project.json. Never touches a folder that exists. */
function createProject(data) {
  const p = C.newProject(data);
  if (fs.existsSync(path.join(PROJECTS_DIR, p.id))) throw new Error('Already exists: projects/' + p.id);
  const errors = C.lintProject(loadCommon(), p).filter((i) => i.level === 'error');
  if (errors.length) throw new Error(errors.map((i) => i.msg).join(' '));
  C.projectToFiles(p).forEach((f) => writeOut(PROJECTS_DIR, `${p.id}/${f.path}`, f.content));
  return p.id;
}
/** Changes project.json with the data of the app's form. */
function updateProject({ project, base, data }) {
  if (!projectIds().includes(project)) throw new Error('Project not found: ' + project);
  writeOut(PROJECTS_DIR, project + '/project.json', C.editProject(loadCommon(), readProject(project), data, base));
  return project;
}
/** Moves a project's own item to library/ and adds it to the project's `uses`. `notes` are the ones the person confirmed. */
function shareItem({ project, key, notes }) {
  const plan = C.planShare(loadCommon(), allProjects(), String(project || ''), String(key || ''));
  if (plan.blockers.length) throw new Error(plan.blockers.join(' '));
  if (JSON.stringify(plan.notes) !== JSON.stringify(notes || [])) throw new Error('The files have changed since this page was loaded. Reload it and try again.');
  const file = C.pathFor(plan.item);
  const rel = plan.item.type === 'skill' ? path.dirname(file) : file;
  const from = path.join(PROJECTS_DIR, project, rel); const to = path.join(LIB_DIR, rel);
  if (!fs.existsSync(from)) throw new Error(`projects/${project}/${rel} not found: the item is in another subfolder. Move it by hand.`);
  if (fs.existsSync(to)) throw new Error('Already exists: library/' + rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
  try { writeOut(PROJECTS_DIR, project + '/project.json', plan.manifest); } catch (e) { fs.renameSync(to, from); throw e; }
  return 'library/' + rel;
}
/** The project of --project, or null. Stops when it does not exist or cannot be read. */
function currentProject() {
  if (flags.project === undefined) return null;
  if (!projectIds().includes(flags.project)) die(`Project not found: ${flags.project === true ? '(give an id)' : flags.project}. Use: node cli/aic.mjs projects`);
  const p = readProject(flags.project);
  if (p.problem) die(`projects/${p.id}: ${p.problem}`);
  return p;
}
/** The common library or, with --project, what that project sees. */
function loadLib() {
  const project = currentProject();
  return project ? C.projectLib(loadCommon(), project) : loadCommon();
}
/** What the app sees: the common library or one project of this server. Throws when the project does not exist. */
function libOf(project) {
  if (!project) return loadLib();
  if (!projectIds().includes(project)) throw new Error('Project not found: ' + project);
  return C.projectLib(loadCommon(), readProject(project));
}
/** Hook items by id from the library on disk (deprecated ones are skipped). */
function libHooks(ids, lib) {
  if (!ids || !ids.length) return [];
  const L = C.indexLib(lib || loadLib());
  return ids.map((id) => L.get('hook', id)).filter((hk) => hk && hk.status !== 'deprecated');
}
/** Relative paths of the text files under `base` (ignored folders skipped); with binary, the other files too. */
function listFiles(base, prefix = '', out = [], binary = false) {
  for (const name of fs.readdirSync(path.join(base, prefix))) {
    const rel = prefix ? prefix + '/' + name : name;
    if (C.IGNORED_DIRS.includes(name) || (name.startsWith('.') && !['.github', '.claude', '.cursor', '.gitignore'].includes(name))) continue;
    const st = fs.statSync(path.join(base, rel));
    if (st.isDirectory()) listFiles(base, rel, out, binary);
    else if (C.isTextFile(rel) ? st.size < 1024 * 1024 : binary) out.push(rel);
  }
  return out;
}
/** Reads the files under `base` that match the patterns, applying the core limits. */
function readMatching(base, patterns) {
  const m = C.matchPaths(listFiles(base), patterns);
  const lim = C.limitFiles(m.matched.map((p) => ({ path: p, content: fs.readFileSync(path.join(base, p), 'utf8') })));
  return Object.assign(lim, { unmatched: m.unmatched });
}
/** Binary files (images, PDF…) as attachments within the core limits; warns about the ones left out. */
function readAttachments(base, rels, input) {
  const picked = C.limitAttachments(rels.map((rel) => C.attachment(rel, fs.statSync(path.join(base, rel)).size, null)));
  picked.attachments.forEach((a) => { a.data = fs.readFileSync(path.join(base, a.path)).toString('base64'); });
  if (picked.skipped.length) console.log(c.y(`⚠ Input «${input.name}»: too large to attach (max ${C.fmtBytes(C.ATTACH_LIMITS.maxFileBytes)} per file, ${C.fmtBytes(C.ATTACH_LIMITS.maxTotalBytes)} in total): ${picked.skipped.join(', ')}`));
  return picked.attachments;
}
/** Value for a file/folder input: `@path` (or any value when the input type is file/folder). */
function readInputPath(raw, input) {
  const p = path.resolve(String(raw).replace(/^@/, ''));
  if (!fs.existsSync(p)) die(`Input «${input.name}»: path not found: ${p}`);
  if (fs.statSync(p).isDirectory()) {
    const res = readMatching(p, [input.pattern || '**']);
    const bins = C.matchPaths(listFiles(p, '', [], true).filter((rel) => !C.isTextFile(rel)), [input.pattern || '**']).matched;
    const atts = readAttachments(p, bins, input);
    if (!res.files.length && !atts.length) die(`Input «${input.name}»: no files in ${p}${input.pattern ? ' matching ' + input.pattern : ''}`);
    return C.fileValue(res.files, res, atts);
  }
  const rel = path.relative(process.cwd(), p);
  const name = !rel || rel.startsWith('..') ? path.basename(p) : rel;
  if (!C.isTextFile(p)) {
    const atts = readAttachments(path.dirname(p), [path.basename(p)], input);
    if (!atts.length) die(`Input «${input.name}»: ${p} is too large to attach`);
    atts[0].path = name;
    return C.fileValue([], null, atts);
  }
  return C.fileValue([{ path: name, content: fs.readFileSync(p, 'utf8') }]);
}
/** Writes a file (string, Buffer/Uint8Array or stored { b64 } content); scripts keep their executable bit. */
function writeOut(base, rel, data) {
  const full = path.join(base, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const isStored = data && typeof data === 'object' && !(data instanceof Uint8Array);
  fs.writeFileSync(full, isStored ? C.contentToData(data) : data);
  if (typeof data === 'string' && C.isExecutable(rel, data)) fs.chmodSync(full, 0o755);
}

/* ---------------- minimal PNG for M365 icons ---------------- */
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let x = n; for (let k = 0; k < 8; k++) x = x & 1 ? 0xEDB88320 ^ (x >>> 1) : x >>> 1; t[n] = x >>> 0; } return t; })();
const crc32 = (buf) => { let x = 0xFFFFFFFF; for (const b of buf) x = CRC[(x ^ b) & 0xFF] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; };
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) { const p = pixel(x, y); p.forEach((v, i) => { raw[y * (size * 4 + 1) + 1 + x * 4 + i] = v; }); }
  }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function iconPng(ic) {
  const hex = (ic.color || '#6E56CF').replace('#', '');
  const a = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  const b = [0x2f, 0xb5, 0xd2];
  const s = ic.size;
  if (ic.outline) return png(s, (x, y) => { const d = Math.hypot(x - s / 2 + 0.5, y - s / 2 + 0.5); return d < s / 2 - 2 && d > s / 2 - 4.5 ? [255, 255, 255, 255] : (d < s / 6 ? [255, 255, 255, 255] : [0, 0, 0, 0]); });
  return png(s, (x, y) => { const t = (x + y) / (2 * s); return [...a.map((v, i) => Math.round(v + (b[i] - v) * t)), 255]; });
}

/* ---------------- interaction ---------------- */
let rl = null;
const lineQueue = []; const waiters = []; let stdinClosed = false;
function ensureRl() {
  if (rl) return;
  rl = readline.createInterface({ input: process.stdin, terminal: process.stdin.isTTY });
  rl.on('line', (l) => { const w = waiters.shift(); if (w) w(l); else lineQueue.push(l); });
  rl.on('close', () => { stdinClosed = true; while (waiters.length) waiters.shift()(null); });
}
/** Next input line, or null when there is nobody to answer (stdin closed: cron, CI, pipes). */
const askLine = (q) => { ensureRl(); if (q) process.stdout.write(q); if (lineQueue.length) return Promise.resolve(lineQueue.shift()); if (stdinClosed) return Promise.resolve(null); return new Promise((res) => waiters.push(res)); };
const ask = async (q) => (await askLine(q)) || '';
async function readMultiline(prompt) {
  console.log(prompt + c.dim(' (finish with a line containing only EOF)'));
  const lines = [];
  for (;;) { const l = await ask(''); if (l.trim() === 'EOF' || (stdinClosed && !lineQueue.length && l === '')) break; lines.push(l); }
  if (stdinClosed && !lines.length) throw new Error('No answer received: the input is closed. Use another --provider to run without a terminal.');
  return lines.join('\n');
}

/* ---------------- LLM providers ---------------- */
/* ---------------- agent CLIs (your subscription, no API billing) ---------------- */
/** Copilot CLI, Claude Code and Codex in non-interactive mode, signed in with the user's own account. */
const AGENT_CLIS = {
  copilot: { label: 'GitHub Copilot CLI', bin: () => flags['copilot-bin'] || process.env.AIC_COPILOT_BIN || 'copilot', apiKeys: [], install: 'npm install -g @github/copilot (then /login)' },
  claude: { label: 'Claude Code', bin: () => flags['claude-bin'] || process.env.AIC_CLAUDE_BIN || 'claude', apiKeys: ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN'], install: 'npm install -g @anthropic-ai/claude-code (then run claude and /login with your Pro/Max/Ultra plan)' },
  codex: { label: 'Codex CLI', bin: () => flags['codex-bin'] || process.env.AIC_CODEX_BIN || 'codex', apiKeys: ['CODEX_API_KEY', 'OPENAI_API_KEY'], install: 'npm install -g @openai/codex (then codex login, «Sign in with ChatGPT»)' }
};
/** Environment for agent CLIs: this Node on PATH (they are Node scripts) and, unless --use-api-keys, no API keys so they use the subscription login. */
function agentEnv(kind) {
  const env = Object.assign({}, process.env, { PATH: [path.dirname(process.execPath), process.env.PATH].filter(Boolean).join(path.delimiter) });
  if (!flags['use-api-keys']) AGENT_CLIS[kind].apiKeys.forEach((k) => { delete env[k]; });
  return env;
}
/**
 * Builds a non-interactive call. allowAll = let the agent edit files and run commands in cwd.
 * Prompts over ~100 KB go through a temp file (argv strings are capped at ~128 KB on Linux).
 */
function agentInvocation(kind, { system, prompt, model, allowAll, extra, hooks, attachments }) {
  const args = []; let input; let tmp = null; const notes = [];
  // Attachments (images, PDF…) go to a temp folder the agent may read; the prompt tells it where they are
  const attached = [];
  if (attachments && attachments.length) {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aic-'));
    const dir = path.join(tmp, 'attachments'); fs.mkdirSync(dir);
    attachments.forEach((a, i) => {
      if (!a || !a.data) return;
      let name = path.basename(String(a.path || 'file-' + (i + 1))).replace(/[^\w.\- ]+/g, '_') || 'file-' + (i + 1);
      if (attached.some((x) => path.basename(x.file) === name)) name = (i + 1) + '-' + name;
      const file = path.join(dir, name);
      fs.writeFileSync(file, Buffer.from(String(a.data), 'base64'));
      attached.push({ file, path: String(a.path || name), mime: String(a.mime || C.mimeOf(name)) });
    });
    if (attached.length) {
      prompt += '\n\n## Attached files on disk\n\nOpen or view each of these files before you answer (they are the input files named above):\n\n' + attached.map((x) => `- \`${x.path}\` → ${x.file}`).join('\n');
      notes.push({ kind: 'info', text: `📎 ${attached.length} attached file(s): ${attached.map((x) => x.path).join(', ')}` });
    }
  }
  const full = system ? `${system}\n\n---\n\n${prompt}` : prompt;
  const viaFile = (text) => {
    tmp = tmp || fs.mkdtempSync(path.join(os.tmpdir(), 'aic-'));
    const pf = path.join(tmp, 'prompt.md');
    fs.writeFileSync(pf, text);
    return { file: pf, msg: `Read the file ${pf} completely and follow its instructions exactly. It is the full prompt for this step.` };
  };
  if (kind === 'copilot') {
    let p = full;
    if (Buffer.byteLength(p) > 100000) { const f = viaFile(p); p = f.msg; }
    if (tmp) args.push('--add-dir', tmp);
    args.unshift('-p', p);
    args.push('-s', '--no-ask-user');
    if (allowAll) args.push('--allow-all-tools');
  } else if (kind === 'claude') {
    if (Buffer.byteLength(full) > 100000) { const f = viaFile(full); args.push('-p', f.msg); }
    else { args.push('-p', prompt); if (system) args.push('--append-system-prompt', system); }
    if (tmp) args.push('--add-dir', tmp);
    // stream-json: one JSON event per line (tool calls, messages, final result) so progress can be shown live
    args.push('--output-format', 'stream-json', '--verbose');
    // dontAsk: anything that would need approval is denied (reading is fine) · acceptEdits + Bash: edits and commands
    if (allowAll) args.push('--permission-mode', 'acceptEdits', '--allowedTools', 'Bash');
    else args.push('--permission-mode', 'dontAsk');
    // Workflow guardrails: run-only settings (scripts in a temp folder), the repository is not touched
    const active = (hooks || []).filter((hk) => C.hookTargets(hk).includes('claude'));
    if (active.length) {
      tmp = tmp || fs.mkdtempSync(path.join(os.tmpdir(), 'aic-'));
      const dir = path.join(tmp, 'hooks'); fs.mkdirSync(dir);
      active.forEach((hk) => { if (String(hk.body || '').trim()) fs.writeFileSync(path.join(dir, hk.id + '.sh'), hk.body, { mode: 0o755 }); });
      const cmd = (hk) => String(hk.command || '').trim() || `bash ${JSON.stringify(path.join(dir, hk.id + '.sh'))}`;
      const sf = path.join(tmp, 'settings.json');
      fs.writeFileSync(sf, JSON.stringify(C.claudeHooks(active, cmd), null, 2));
      args.push('--settings', sf);
      notes.push({ kind: 'info', text: `🛡 guardrails active: ${active.map((hk) => hk.id).join(', ')}` });
    }
  } else if (kind === 'codex') {
    // exec prints only the final message on stdout (progress goes to stderr); the prompt comes from stdin
    args.push('exec', '--skip-git-repo-check', '--color', 'never', '--sandbox', allowAll ? 'workspace-write' : 'read-only');
    input = full;
  } else throw new Error('Unknown agent CLI: ' + kind);
  if (kind !== 'claude' && (hooks || []).length) notes.push({ kind: 'warn', text: `guardrail hooks (${hooks.map((hk) => hk.id).join(', ')}) are not applied with ${AGENT_CLIS[kind].label}: only the hooks already in the repository run. Use Claude Code to enforce them.` });
  if (model) args.push(kind === 'codex' ? '-m' : '--model', model);
  if (extra && extra.length) args.push(...extra);
  if (kind === 'codex') args.push('-');
  return { bin: AGENT_CLIS[kind].bin(), args, input, env: agentEnv(kind), notes, cleanup: () => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); } };
}
/**
 * Runs a Check node command in cwd (bash; cmd on Windows). Resolves { code, output, timedOut };
 * output = stdout + stderr, last 20 000 characters. onLine(text) receives each line as it comes.
 */
function runCheckCommand(command, { cwd, timeout, onLine, files, inputs, projectDir }) {
  const env = { ...process.env }; let tmp = null;
  if (C.usesCheckDirs(command)) {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aic-check-'));
    [['files', files], ['inputs', inputs]].forEach(([dir, list]) => {
      fs.mkdirSync(path.join(tmp, dir));
      (Array.isArray(list) ? list : []).forEach((f) => { const rel = C.safeRelPath(f && f.path); if (rel) writeOut(path.join(tmp, dir), rel, String(f.content == null ? '' : f.content)); });
    });
    Object.assign(env, { AIC_RUN_FILES: path.join(tmp, 'files'), AIC_RUN_INPUTS: path.join(tmp, 'inputs'), AIC_PROJECT_DIR: projectDir || LIB_DIR });
    command = C.checkCommandLine(command, process.platform === 'win32');
  }
  const clean = () => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); };
  let p;
  const promise = new Promise((resolve, reject) => {
    p = spawn(command, { cwd, env, shell: process.platform === 'win32' ? true : '/bin/bash', stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; p.kill('SIGTERM'); setTimeout(() => { if (p.exitCode === null) p.kill('SIGKILL'); }, 3000); }, (timeout || C.CHECK_TIMEOUT) * 1000);
    const take = (stream) => { let buf = ''; stream.on('data', (d) => {
      output += d; if (output.length > 40000) output = output.slice(-20000);
      buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim() && onLine) onLine(l); }
    }); };
    take(p.stdout); take(p.stderr);
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (code) => { clearTimeout(timer); resolve({ code: timedOut ? 124 : (code === null ? 1 : code), output: output.slice(-20000), timedOut }); });
  });
  return { promise: promise.finally(clean), kill: () => { if (p && p.exitCode === null) p.kill('SIGTERM'); } };
}
/** Folder of a project, or the common library: what {{project_dir}} means in a check. */
const projectDirOf = (project) => project ? path.join(PROJECTS_DIR, project) : LIB_DIR;
/* ---------------- live agent output ---------------- */
const clip = (t, n) => { t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
/** One-line summary of a tool call (Bash command, file path, pattern…). */
function toolSummary(name, input) {
  const i = input || {};
  const arg = i.command || i.file_path || i.path || i.pattern || i.url || i.query || i.description || i.prompt || '';
  return clip(name + (arg ? ': ' + arg : ''), 160);
}
/** Turns one Claude Code stream-json event into progress events; returns the final result when it is the result event. */
function claudeEvent(o, emit) {
  if (o.type === 'system' && o.subtype === 'init') emit({ type: 'log', kind: 'info', text: `session started · model ${o.model || '?'} · ${o.permissionMode || ''}` });
  else if (o.type === 'assistant' && o.message) {
    (o.message.content || []).forEach((b) => {
      if (b.type === 'tool_use') emit({ type: 'log', kind: 'tool', text: toolSummary(b.name, b.input) });
      else if (b.type === 'text' && b.text.trim()) emit({ type: 'log', kind: 'text', text: clip(b.text, 300) });
      else if (b.type === 'thinking') emit({ type: 'log', kind: 'think', text: 'thinking…' });
    });
  } else if (o.type === 'user' && o.message && Array.isArray(o.message.content)) {
    o.message.content.forEach((b) => { if (b.type === 'tool_result' && b.is_error) emit({ type: 'log', kind: 'warn', text: clip(typeof b.content === 'string' ? b.content : JSON.stringify(b.content), 240) }); });
  } else if (o.type === 'result') {
    (o.permission_denials || []).forEach((d) => emit({ type: 'log', kind: 'warn', text: 'permission denied · ' + toolSummary(d.tool_name, d.tool_input) }));
    emit({ type: 'log', kind: 'info', text: `finished · ${o.num_turns || '?'} turns · ${((o.duration_ms || 0) / 1000).toFixed(1)}s` });
    return { result: o.is_error ? null : String(o.result || ''), error: o.is_error ? String(o.result || o.subtype || 'error') : null };
  }
  return null;
}
/**
 * Spawns an agent CLI and reports progress through onEvent({ type: 'log', kind, text }) while it works.
 * Claude Code: parsed stream-json · Copilot/Codex: their stderr progress lines (stdout is the answer).
 * Returns { promise, kill }.
 */
function runAgent(kind, inv, { cwd, onEvent }) {
  const emit = (e) => { try { onEvent && onEvent(e); } catch (x) { /* listener gone */ } };
  (inv.notes || []).forEach((n) => emit(Object.assign({ type: 'log' }, n)));
  let p;
  const promise = new Promise((resolve, reject) => {
    p = spawn(inv.bin, inv.args, { cwd, env: inv.env, stdio: [inv.input !== undefined ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    if (inv.input !== undefined) p.stdin.end(inv.input);
    let out = ''; let err = ''; let final = null;
    const lines = (stream, fn) => { let buf = ''; stream.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { fn(buf.slice(0, i)); buf = buf.slice(i + 1); } }); stream.on('end', () => { if (buf) fn(buf); }); };
    if (kind === 'claude') {
      lines(p.stdout, (l) => {
        if (!l.trim()) return;
        let o; try { o = JSON.parse(l); } catch (e) { out += l + '\n'; return; }
        const r = claudeEvent(o, emit); if (r) final = r;
      });
    } else {
      lines(p.stdout, (l) => { out += l + '\n'; });
    }
    lines(p.stderr, (l) => { err += l + '\n'; if (err.length > 20000) err = err.slice(-10000); if (l.trim()) emit({ type: 'log', kind: kind === 'claude' ? 'warn' : 'info', text: clip(l, 300) }); });
    p.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`«${inv.bin}» not found in PATH. Install it: ${AGENT_CLIS[kind].install}`) : e));
    p.on('close', (code, signal) => {
      const answer = final ? final.result : out.trim();
      if (final && final.error) return reject(new Error(`${AGENT_CLIS[kind].label} failed: ${final.error}`));
      if (code === 0 && answer && answer.trim()) return resolve(answer.trim());
      reject(new Error(`${AGENT_CLIS[kind].label} ${signal ? 'was stopped (' + signal + ')' : code === 0 ? 'returned an empty answer' : 'exited with code ' + code}: ${(err || out).slice(-800)}`));
    });
  });
  return { promise, kill: () => { if (p && p.exitCode === null) p.kill('SIGTERM'); } };
}
/** Prints agent progress in the terminal: "  · 0:42 🔧 Bash: npm test". */
function logAgentEvent(t0) {
  const ico = { tool: '🔧', text: '💬', think: '💭', warn: '⚠', info: '·' };
  return (e) => {
    if (e.type !== 'log') return;
    const s = Math.floor((Date.now() - t0) / 1000);
    const line = `  ${c.dim(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'))} ${ico[e.kind] || '·'} ${e.text}`;
    console.log(e.kind === 'warn' ? c.y(line) : e.kind === 'tool' ? line : c.dim(line));
  };
}
const READ_ONLY_NOTE = '\n\n---\nThis run is read-only: you cannot write files or run commands, so do not try. The input files and the previous results are already included above; their names are not paths on this disk. Put the complete deliverable, with every requested file in its own block, in your final answer.';
const AGENTIC_NOTE = '\n\n---\nYou are working inside the current repository and can use your tools (read/edit files, run commands). When you finish this step, answer with the complete step deliverable in Markdown.';
function makeLLM(provider, runDir, lib) {
  if (flags.model === true || (flags['force-model'] && !flags.model)) die('Pass the model: --model <model> [--force-model]');
  return async (composed, info) => {
    const picked = C.resolveModel(composed.modelPrefs, provider, { general: flags.model || '', known: C.modelList(lib, provider), force: !!flags['force-model'] });
    const model = picked.model;
    if (provider !== 'manual') {
      if (model) info.step.model = model;
      const note = C.skippedModelsText(picked);
      if (note) { console.log(c.dim('  · ' + note)); if (info.log) info.log({ kind: 'info', text: note }); }
    }
    const tag = String(info.run.steps.length).padStart(2, '0');
    fs.writeFileSync(path.join(runDir, `${tag}-${C.slugify(composed.title)}.prompt.md`), composed.full);
    console.log(`\n${c.m('◆')} ${c.b(composed.title)} ${c.dim('· ' + provider + (composed.agent ? ' · agent ' + composed.agent : '') + (model && provider !== 'manual' ? ' · model ' + model : ''))}`);
    return callProvider(provider, model, composed, info);
  };
}
/** One call to an AI provider. opts.isolated: agent CLIs answer without tools from an empty folder (skill evaluations). */
async function callProvider(provider, model, composed, info, opts) {
  const isolated = !!(opts && opts.isolated);
  switch (provider) {
    case 'manual': {
      console.log(c.dim('─'.repeat(60)));
      console.log(composed.full);
      console.log(c.dim('─'.repeat(60)));
      if (info.kind === 'condition') console.log(c.y('Options: ' + info.options.join(' · ')));
      return readMultiline(c.cy('Paste your AI answer:'));
    }
    case 'anthropic': {
      const key = process.env.ANTHROPIC_API_KEY || die('Missing ANTHROPIC_API_KEY');
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: model || process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 8000, system: composed.system, messages: [{ role: 'user', content: C.anthropicContent(composed) }] }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ? d.error.message : 'HTTP ' + r.status);
      return d.content.filter((x) => x.type === 'text').map((x) => x.text).join('\n');
    }
    case 'openai': case 'ollama': case 'azure': {
      let url; const headers = { 'content-type': 'application/json' }; const body = { messages: [{ role: 'system', content: composed.system }, { role: 'user', content: C.openaiContent(composed) }] };
      if (provider === 'azure') {
        const ep = process.env.AZURE_OPENAI_ENDPOINT || die('Missing AZURE_OPENAI_ENDPOINT');
        const dep = model || process.env.AZURE_OPENAI_DEPLOYMENT || die('Pass --model <deployment> or set AZURE_OPENAI_DEPLOYMENT');
        url = `${ep.replace(/\/$/, '')}/openai/deployments/${dep}/chat/completions?api-version=${process.env.AZURE_OPENAI_API_VERSION || '2024-10-21'}`;
        headers['api-key'] = process.env.AZURE_OPENAI_API_KEY || die('Missing AZURE_OPENAI_API_KEY');
      } else {
        const base = provider === 'ollama' ? (process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1') : (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1');
        url = base.replace(/\/$/, '') + '/chat/completions';
        const key = provider === 'openai' ? (process.env.OPENAI_API_KEY || '') : '';
        if (key) headers.Authorization = 'Bearer ' + key;
        body.model = model || (provider === 'ollama' ? 'llama3.1' : (process.env.OPENAI_MODEL || 'gpt-4.1'));
      }
      const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((d.error && (d.error.message || JSON.stringify(d.error))) || 'HTTP ' + r.status);
      return d.choices[0].message.content;
    }
    case 'copilot': case 'claude-code': case 'codex': {
      const kind = provider === 'claude-code' ? 'claude' : provider;
      const envArgs = process.env[{ copilot: 'AIC_COPILOT_ARGS', claude: 'AIC_CLAUDE_ARGS', codex: 'AIC_CODEX_ARGS' }[kind]];
      const inv = agentInvocation(kind, { system: composed.system, prompt: composed.user + (isolated ? '' : flags['read-only'] ? READ_ONLY_NOTE : AGENTIC_NOTE), model,
        allowAll: !isolated && !flags['read-only'] && envArgs === undefined, extra: envArgs && !isolated && !flags['read-only'] ? envArgs.split(/\s+/).filter(Boolean) : [], hooks: libHooks(composed.hooks), attachments: composed.attachments });
      const term = isolated ? () => {} : logAgentEvent(Date.now());
      const empty = isolated ? fs.mkdtempSync(path.join(os.tmpdir(), 'aic-eval-')) : null;
      const run = runAgent(kind, inv, { cwd: empty || (flags.cwd ? path.resolve(flags.cwd) : process.cwd()), onEvent: (e) => { term(e); if (e.type === 'log' && info.log) info.log(e); } });
      try { return await run.promise; }
      finally { inv.cleanup(); if (empty) fs.rmSync(empty, { recursive: true, force: true }); }
    }
    case 'github': die('GitHub Models was retired by GitHub on 2026-07-30. Use --provider copilot (your Copilot plan gives access to GPT and Claude models).');
    default: die('Unknown provider: ' + provider + ' (manual|copilot|claude-code|codex|anthropic|openai|azure|ollama)');
  }
}

/* ---------------- commands ---------------- */
const HELP = `
${c.b('AI Center · CLI')}  ${c.dim('v' + C.VERSION)}

${c.b('Usage')}  node cli/aic.mjs <command> [options]

  ${c.cy('list')} [type]                      List the library (workflow, agent, prompt, skill, instruction, knowledge, mcp, hook)
  ${c.cy('lint')}                             Validate the library (exit code 1 on errors)
  ${c.cy('bundle')}                           Regenerate library/library.bundle.js (to open index.html without a server)
  ${c.cy('export')} <target...|all> [--out dir] [--tag t]
                                   Targets: copilot · m365 · claude · cursor · generic
  ${c.cy('runbook')} <workflow> [--flavor copilot|claude|m365|generic]
                                   Print the E2E runbook of a workflow
  ${c.cy('run')} <workflow> [--input key=value ...] [--provider p] [--model m] [--force-model] [--auto-approve] [--cwd dir] [--write-files dir] [--read-only]
                                   Run a workflow end to end. Output files go to runs/<run>/files/;
                                   ✔ Check nodes run their command in --cwd (default .);
                                   --write-files also writes them into <dir> (e.g. your repository)
                                   File/folder inputs: --input spec=@docs/spec.md · --input refs=@docs/
                                   Step context files are read from --context-dir (default --cwd or .);
                                   agentic providers read them themselves (force with --inline-context)
                                   Providers: manual (default) · copilot (Copilot CLI) · claude-code · codex
                                              anthropic · openai · azure · ollama
                                   copilot/claude-code/codex use your subscription login (API keys in the
                                   environment are ignored unless --use-api-keys)
                                   --model is used by the steps without a preferred model (step > prompt > agent);
                                   --force-model uses it in every step
                                   --read-only: agents cannot edit files or run commands (checks still run). Use it when
                                   they read documents from others
                                   Exit code: 0 completed · 1 error · 2 waiting for a human review (no terminal)
  ${c.cy('eval')} <skill> [--provider p] [--model m] [--judge-model m] [--target 90] [--repeat 1]
                                   Score a skill over its cases (skills/<id>/evals/evals.json), with and without it.
                                   Exit code: 0 target reached · 1 below it or error
                                   --generate [n] drafts the cases with the AI when the skill has none
  ${c.cy('improve')} <skill> [same options] [--max-rounds 5] [--patience 2] [--max-calls 150] [--auto-approve]
                                   Rewrite and re-evaluate the skill until it reaches the target or stops improving,
                                   then show the diff and ask before saving. --judge-model also rewrites.
                                   Without a terminal it exits with 2 and leaves the proposal in runs/
                                   --apply <run folder> saves a pending proposal
  ${c.cy('resume')} [run folder]              Continue a run that is waiting for a review, or retry the step where it failed. Without a folder,
                                   lists what is waiting. --approve [--comment "…"] | --changes "…" | --option "…" | --discard
  ${c.cy('schedule')} [list]                  Workflows and skills that run by themselves (launchd on macOS)
  ${c.cy('schedule add')} <id> --workflow <id> --cron "0 9 * * 1-5" [--input k=v ...] [--provider claude-code]
                                   Save it in library/schedules/ and turn it on. Also: --skill <id> [--action improve|eval]
                                   --name n · --model m [--force-model] · --judge-model m · --cwd dir · --auto-approve
                                   --max-minutes 120 · --notify always|problems|never
  ${c.cy('schedule')} on|off|delete <id>      Turn it on (again after editing its file), off, or delete it
  ${c.cy('schedule run')} <id> [--wait]       Run it now · ${c.cy('schedule log')} <id> shows its last result
  ${c.cy('serve')} [--port 4317] [--cwd dir]       Serve the app on localhost with a bridge to your agent CLIs (Copilot CLI,
                                   Claude Code, Codex): the app runs and generates with your subscription login.
                                   --copilot-bin/--claude-bin/--codex-bin <path> · --use-api-keys to keep API keys
  ${c.cy('new')} <type> "<name>"               Create an item from a template
  ${c.cy('projects')}                         List the projects (squads) in projects/
  ${c.cy('new project')} "<name>"              Create projects/<id>/project.json
  ${c.cy('agents-md')}                        Regenerate the framework AGENTS.md (for agents working in this repo)

${c.b('Global options')}
  --lib <dir>    Library folder (default ./library). Projects are read from the projects/ folder next to it
  --project <id> Work as one squad: its pieces, the common ones it uses and what they need.
                 For list, lint, export, runbook, run, resume and new

${c.b('Examples')}
  node cli/aic.mjs export copilot --out ../my-repo
  node cli/aic.mjs run feature-e2e --input idea="Export invoices to PDF" --provider copilot --cwd ../my-repo
  node cli/aic.mjs run bugfix --input symptoms="…" --provider codex --auto-approve
`;

const PROJECT_COMMANDS = ['list', 'lint', 'export', 'runbook', 'run', 'resume', 'new'];
async function main() {
  // The other commands write in the common library: ignoring the flag there would do the wrong thing in silence
  if (flags.project !== undefined && !PROJECT_COMMANDS.includes(cmd)) die(`«${cmd}» does not support --project yet (${PROJECT_COMMANDS.join(', ')})`);
  switch (cmd) {
    case 'help': case '-h': case '--help': console.log(HELP); break;

    case 'list': {
      const lib = loadLib();
      const types = pos[0] ? [pos[0]] : C.TYPE_ORDER;
      types.forEach((t) => {
        const items = lib.items.filter((i) => i.type === t);
        if (!items.length) return;
        console.log('\n' + c.b(`${C.TYPES[t].icon} ${C.TYPES[t].label} (${items.length})`));
        items.forEach((i) => console.log(`  ${c.cy(i.id.padEnd(28))} ${i.name} ${c.dim('· ' + [i.status, i.author, i.area].filter(Boolean).join(' · '))}${i._project ? c.m(i._replaces ? ' · replaces the common one' : ' · own') : ''}`));
      });
      console.log();
      break;
    }

    case 'projects': {
      const common = loadCommon();
      const ids = projectIds();
      if (!ids.length) console.log('No projects yet. Create one with: node cli/aic.mjs new project "<name>"');
      ids.forEach((id) => {
        const p = readProject(id);
        if (p.problem) { console.log(`${c.cy(id.padEnd(20))} ${c.r('✖ ' + p.problem)}`); return; }
        console.log(`${c.cy(id.padEnd(20))} ${c.b(p.name)} ${c.dim('· ' + [p.area, p.owners.join(', '), `${p.items.length} own`, `${C.projectLib(common, p).items.length} of ${common.items.length} items in total`].filter(Boolean).join(' · '))}`);
      });
      break;
    }

    case 'lint': {
      const lib = loadLib();
      const project = currentProject();
      // Without --project, the common library and every project: a change in the first can break the others
      const issues = project ? C.lintProject(loadCommon(), project)
        : [...C.lint(lib), ...projectIds().flatMap((id) => C.lintProject(lib, readProject(id)).map((i) => (i.type === 'project' ? i : Object.assign({}, i, { where: id }))))];
      const col = { error: c.r, warn: c.y, info: c.cy };
      issues.forEach((i) => console.log(`${col[i.level]((i.level.toUpperCase()).padEnd(6))} ${c.b((i.where ? i.where + ' › ' : '') + i.type + ':' + i.id)} ${i.msg}`));
      const e = issues.filter((i) => i.level === 'error').length;
      console.log(`\n${lib.items.length} items · ${e ? c.r(e + ' errors') : c.g('0 errors')} · ${issues.filter((i) => i.level === 'warn').length} warnings · ${issues.filter((i) => i.level === 'info').length} suggestions`);
      process.exit(e ? 1 : 0);
      break;
    }

    case 'bundle': {
      const lib = loadLib();
      fs.writeFileSync(path.join(LIB_DIR, 'library.bundle.js'), C.serializeBundle(lib, allProjects()));
      console.log(c.g('✔') + ` library.bundle.js regenerated (${lib.items.length} items, ${projectIds().length} projects)`);
      break;
    }

    case 'export': {
      const project = currentProject();
      if (project && flags.tag) die('Use --project or --tag, not both');
      const lib = loadLib();
      let targets = pos.length ? pos : project && project.targets.length ? project.targets : ['copilot'];
      const unknown = targets.filter((t) => t !== 'all' && !C.EXPORTERS[t]);
      if (project && unknown.length) die('Unknown target: ' + unknown.join(', '));
      if (targets.includes('all')) targets = Object.keys(C.EXPORTERS);
      const out = path.resolve(flags.out || path.join(ROOT, 'dist', project ? project.id : ''));
      const files = C.exportTargets(lib, targets, { tag: flags.tag });
      files.forEach((f) => writeOut(out, f.path, f.icon ? iconPng(f.icon) : f.content));
      console.log(c.g('✔') + ` ${files.length} files (${targets.join(', ')}) → ${out}`);
      break;
    }

    case 'runbook': {
      const lib = loadLib();
      const wf = lib.items.find((i) => i.type === 'workflow' && i.id === pos[0]) || die('Workflow not found: ' + pos[0]);
      console.log(C.workflowRunbook(lib, wf, flags.flavor || 'generic'));
      break;
    }

    case 'schedule': await scheduleCommand(); break;

    case 'eval': case 'improve': await skillLab(cmd); break;

    case 'run': case 'resume': {
      const saved = cmd === 'resume' ? await prepareResume() : null;
      if (cmd === 'resume' && !saved) break;
      const lib = loadLib();
      if (saved) pos[0] = saved.run.workflow;
      const wf = lib.items.find((i) => i.type === 'workflow' && i.id === pos[0]) || die('Workflow not found: ' + (pos[0] || '(give an id)') + '. Use: node cli/aic.mjs list workflow');
      const errors = C.validateWorkflow(lib, wf).filter((i) => i.level === 'error');
      if (errors.length) die('The workflow has errors:\n  ' + errors.map((e) => e.msg).join('\n  '));
      if (saved) { const why = C.resumeProblem(wf, saved.run); if (why) die(why); }
      const inputs = {};
      flags.input.forEach((kv) => { const [k, v] = String(kv).split(/=(.*)/s); inputs[k] = v; });
      for (const i of saved ? [] : wf.inputs) {
        const isPath = i.type === 'file' || i.type === 'folder';
        if (!inputs[i.name] && i.required) inputs[i.name] = await ask(`${c.cy('?')} ${i.label || i.name}${isPath ? c.dim(' [' + i.type + ' path]') : ''}${i.description ? c.dim(' (' + i.description + ')') : ''}: `);
        if (i.required && !String(inputs[i.name] || '').trim()) die(`Missing required input «${i.label || i.name}». Pass --input ${i.name}=…`);
        if (inputs[i.name] && (isPath || String(inputs[i.name]).startsWith('@'))) {
          inputs[i.name] = readInputPath(inputs[i.name], i);
          console.log(c.dim(`  📎 ${i.name}: ${C.inputText(inputs[i.name])}`));
        }
      }
      for (const k of Object.keys(inputs)) if (typeof inputs[k] === 'string' && inputs[k].startsWith('@') && !wf.inputs.some((i) => i.name === k)) inputs[k] = readInputPath(inputs[k], { name: k });
      const agentic = ['copilot', 'claude-code', 'codex'].includes(flags.provider);
      const ctxBase = path.resolve(flags['context-dir'] || flags.cwd || '.');
      const provider = flags.provider || 'manual';
      const runsDir = path.resolve(flags.runs || path.join(ROOT, 'runs'));
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const runDir = saved ? saved.dir : path.join(runsDir, `${stamp}-${wf.id}`);
      fs.mkdirSync(runDir, { recursive: true });
      const writeTo = flags['write-files'] ? path.resolve(flags['write-files'] === true ? '.' : flags['write-files']) : null;
      const saveFiles = (files) => files.forEach((f) => {
        const rel = C.safeRelPath(f.path);
        if (!rel) return;
        writeOut(path.join(runDir, 'files'), rel, f.content);
        if (writeTo) {
          const target = path.resolve(writeTo, rel);
          if (target.startsWith(writeTo + path.sep)) writeOut(writeTo, rel, f.content);
        }
        console.log(c.dim('    📄 ' + rel + (writeTo ? ' → ' + path.relative(process.cwd(), path.join(writeTo, rel)) : '')));
      });
      console.log(`\n${c.b('▶ ' + wf.name)} ${c.dim('· provider ' + provider + ' · ' + path.relative(process.cwd(), runDir))}`);
      // What `resume` needs to go on under the same conditions
      const settings = { project: flags.project || '', provider, model: flags.model || '', forceModel: !!flags['force-model'], cwd: path.resolve(flags.cwd || '.'), contextDir: ctxBase, inlineContext: !!flags['inline-context'], writeFiles: writeTo || '', readOnly: !!flags['read-only'] };
      let decision = saved && saved.decision; // answers only the review that was waiting, not the next ones
      const decided = () => { const d = decision; decision = null; return d; };
      let n = saved ? saved.run.steps.length - 1 : 0;
      // activity.log is appended as the run goes, so it survives a hung or killed run
      const logFile = path.join(runDir, 'activity.log');
      let logged = saved ? saved.run.log.length : 0;
      const flushLog = (r) => { const lines = C.runLogText({ log: r.log.slice(logged) }); logged = r.log.length; if (lines) fs.appendFileSync(logFile, lines + '\n'); };
      const run = await C.runWorkflow(lib, wf, inputs, {
        llm: makeLLM(provider, runDir, lib),
        readFiles: agentic && !flags['inline-context'] ? undefined : async (patterns) => {
          const res = readMatching(ctxBase, patterns);
          console.log(c.dim(`    📂 context: ${res.files.length} file(s) from ${path.relative(process.cwd(), ctxBase) || '.'}${res.omitted ? ` (${res.omitted} omitted by limits)` : ''}`));
          return res;
        },
        human: async ({ node, context, step }) => {
          console.log(`\n${c.y('🧑 Human review:')} ${c.b(step.title)}${node.owner ? c.dim(' · ' + node.owner) : ''}`);
          if (node.instructions) console.log(c.dim(node.instructions));
          const given = decided();
          if (given) { console.log(c.g('  ✔ ' + (given.approved ? 'approved' : 'changes requested')) + (given.notes ? c.dim(' · ' + given.notes) : '')); return given; }
          if (flags['auto-approve']) { console.log(c.g('  ✔ approved automatically')); return { approved: true, notes: 'auto-approve' }; }
          if (context) console.log(c.dim('─'.repeat(60)) + '\n' + context.slice(0, 4000) + (context.length > 4000 ? c.dim('\n…(see the run files)') : '') + '\n' + c.dim('─'.repeat(60)));
          const line = await askLine(c.cy('Approve? [Y]es / [c]hanges: '));
          if (line === null) throw C.pendingReviewError('there is no terminal to ask for approval (use --auto-approve only if nobody needs to review it)');
          const a = line.trim().toLowerCase();
          if (a.startsWith('c') || a.startsWith('n')) return { approved: false, notes: await ask(c.cy('What needs to change? ')) };
          return { approved: true, notes: await ask(c.dim('Comment (optional): ')) };
        },
        exec: async ({ command, timeout, log, run: current }) => {
          const cwd = path.resolve(flags.cwd || '.');
          console.log(`\n${c.m('✔')} ${c.b('Check')} ${c.dim('· in ' + (path.relative(process.cwd(), cwd) || '.'))}\n  ${c.cy('$ ' + command)}`);
          const t0 = Date.now();
          const r = await runCheckCommand(command, { cwd, timeout, files: C.runFiles(current), inputs: C.inputFiles(current.inputs), projectDir: projectDirOf(flags.project), onLine: (l) => { console.log(c.dim('  │ ' + clip(l, 200))); log({ kind: 'info', text: clip(l, 300) }); } }).promise;
          console.log((r.code === 0 ? c.g('  ✔ pass') : c.r('  ✖ fail')) + c.dim(` · exit ${r.code}${r.timedOut ? ' (timed out)' : ''} · ${((Date.now() - t0) / 1000).toFixed(1)}s`));
          return r;
        },
        choose: async ({ edges, answer, options }) => {
          const given = decided();
          if (given) return edges[options.indexOf(given.option)];
          console.log(c.y('Option not recognized in: ') + c.dim(String(answer).split('\n')[0]));
          options.forEach((o, i) => console.log(`  ${i + 1}. ${o}`));
          const line = await askLine(c.cy('Choose an option: '));
          if (line === null) throw C.pendingReviewError('there is no terminal to choose an option');
          const k = parseInt(line, 10) - 1;
          return edges[k] || edges[0];
        },
        onEvent: (type, d, r) => {
          if (type === 'log') flushLog(r);
          if (type === 'step:done') {
            n++;
            fs.writeFileSync(path.join(runDir, `${String(n).padStart(2, '0')}-${C.slugify(d.title)}.md`), `# ${d.title}\n\n${d.decision ? `> Decision: ${d.decision}\n\n` : ''}${d.output || ''}\n`);
            console.log(`${c.g('  ✔')} ${d.title}${d.decision ? c.dim(' → ' + d.decision) : ''}${c.dim(' · ' + C.fmtDuration(d.durationMs))}`);
            if (d.files) saveFiles(d.files);
            if (d.missingFiles) console.log(c.y('    ⚠ missing files: ' + d.missingFiles.join(', ')));
          }
          if (type === 'step:pending') console.log(c.y(`\n  ⏸ ${d.title}: waiting for a person`));
          if (type === 'step:error') console.log(c.r('  ✖ ' + d.title + ': ' + d.error));
          if (type === 'warn') console.log(c.y('  ⚠ ' + d.message));
        }
      }, saved && saved.run);
      run.settings = settings;
      writeJson(path.join(runDir, 'run.json'), run);
      const at = `${run.steps.length}-${run.resumed || 0}`;
      if (run.status === 'pending-review') reviews.mark(runDir, Object.assign({ at, name: wf.name }, run.pending));
      // An error after someone approved would lose the approval: leave it ready to retry
      else if (run.status === 'error' && run.state && run.resumed) reviews.mark(runDir, { at, name: wf.name, kind: 'error', title: run.steps[run.steps.length - 1].title, instructions: run.error, since: run.finishedAt });
      else reviews.clear(runDir);
      fs.writeFileSync(path.join(runDir, 'REPORT.md'), C.runReport(run, wf));
      const produced = C.runFiles(run);
      if (produced.length) console.log(`\n${c.b('📄 ' + produced.length + ' file(s)')} ${c.dim('→ ' + path.relative(process.cwd(), path.join(runDir, 'files')) + (writeTo ? ' and ' + (path.relative(process.cwd(), writeTo) || '.') : ''))}`);
      console.log(`\n${run.status === 'completed' ? c.g('🎉 Completed') : (run.status === 'pending-review' ? c.y : c.r)('⚠ ' + run.status + (run.error ? ': ' + run.error : ''))} · ${C.fmtDuration(run.durationMs)} · report: ${path.relative(process.cwd(), path.join(runDir, 'REPORT.md'))}`);
      if (run.state) console.log(c.dim(`  ${run.status === 'pending-review' ? 'Answer the review' : 'Retry from that step'}: node cli/aic.mjs resume "${shortPath(runDir)}"`));
      if (rl) rl.close();
      process.exit(run.status === 'completed' ? 0 : run.status === 'pending-review' ? 2 : 1);
      break;
    }

    case 'agents-md': {
      const lib = loadLib();
      const intro = '<!-- Generated with: node cli/aic.mjs agents-md -->\n\n';
      const how = `\n## How to run a workflow of this framework\n\n1. Read the workflow JSON in \`library/workflows/<id>.workflow.json\` or, better, its runbook: \`node cli/aic.mjs runbook <id>\`.\n2. Follow the runbook step by step adopting each agent's role (\`library/agents/\`), applying its skills (\`library/skills/\`) and its knowledge (\`library/knowledge/\`).\n3. Stop at human reviews.\n4. To run it automatically: \`node cli/aic.mjs run <id> --provider copilot|claude-code|anthropic|github\`.\n\n## Maintaining the library\n\n- Edit files in \`library/\` following the format in \`docs/FORMAT.md\`.\n- Then: \`node cli/aic.mjs lint && node cli/aic.mjs bundle\`.\n`;
      fs.writeFileSync(path.join(ROOT, 'AGENTS.md'), intro + C.agentsMd(lib, 'library') + how);
      console.log(c.g('✔') + ' AGENTS.md regenerated');
      break;
    }

    case 'new': {
      const type = pos[0]; const name = pos.slice(1).join(' ');
      if (type === 'project' && name) {
        if (flags.project !== undefined) die('A project cannot be inside another one');
        let id; try { id = createProject({ name, targets: ['copilot'] }); } catch (e) { die(e.message); }
        console.log(`${c.g('✔')} Created projects/${id}/project.json\n  Fill in «owners» and «uses» (e.g. "workflow:bugfix"), then: node cli/aic.mjs list --project ${id}`);
        break;
      }
      if (!C.TYPES[type] || !name) die('Usage: new <type|project> "<name>"');
      const project = currentProject();
      const base = project ? path.join(PROJECTS_DIR, project.id) : LIB_DIR;
      const it = C.newItem(type, { id: C.slugify(name), name, description: 'TODO: describe when to use it.', body: type === 'hook' ? '#!/usr/bin/env bash\nset -euo pipefail\ninput="$(cat)"\n# TODO: exit 0 when it does not apply; exit 2 with a reason on stderr to block\nexit 0\n' : '# ' + name + '\n\nTODO\n' }, { lib: loadLib() });
      const f = C.itemToFile(it);
      const full = path.join(base, f.path);
      if (fs.existsSync(full)) die('Already exists: ' + f.path);
      writeOut(base, f.path, f.content);
      console.log(c.g('✔') + ` Created ${project ? 'projects/' + project.id : 'library'}/${f.path}`);
      break;
    }

    case 'serve': { serve(); break; }

    default: console.log(HELP); process.exit(1);
  }
}

/* ---------------- schedules ---------------- */
const schedules = createSchedules({ root: ROOT, libDir: LIB_DIR, runsDir: path.resolve(flags.runs && flags.runs !== true ? flags.runs : path.join(ROOT, 'runs')), loadLib });
const reviews = createReviews({ root: ROOT, runsDir: path.resolve(flags.runs && flags.runs !== true ? flags.runs : path.join(ROOT, 'runs')), schedules });
/** Relative inside this folder, absolute elsewhere: always valid to paste. */
const shortPath = (p) => { const r = path.relative(process.cwd(), p); return r.startsWith('..') ? p : r; };
/** `aic resume`: lists what is waiting, or returns the saved run and the decision for the `run` command to go on. */
async function prepareResume() {
  // «resume --approve <folder>» reads the folder as the value of --approve
  ['approve', 'discard'].forEach((k) => { if (typeof flags[k] === 'string' && !pos[0]) { pos[0] = flags[k]; flags[k] = true; } });
  if (!pos[0]) {
    const all = reviews.list();
    if (!all.length) console.log('Nothing is waiting for you.');
    all.forEach((p) => console.log(`${c.b(p.name)} · ${p.title} ${c.dim('· ' + new Date(p.since).toLocaleString())}${p.running ? c.m(' · continuing now') : p.kind === 'error' ? c.r(' · error') : ''}\n  ${c.cy(`node cli/aic.mjs resume "${shortPath(path.join(reviews.runsDir, p.key))}"`)}`));
    return null;
  }
  ['changes', 'option', 'comment', 'at', 'provider', 'model', 'cwd'].forEach((k) => { if (flags[k] === true) die(`--${k} needs a value`); });
  if (['approve', 'changes', 'option', 'discard'].filter((k) => flags[k]).length > 1) die('Use only one of --approve, --changes, --option and --discard');
  const dir = path.resolve(pos[0]); const p = reviews.pending(dir);
  if (flags.at && (!p || flags.at !== p.at)) die('This run has moved on since that review was opened');
  if (flags.discard) { if (!p) die('This run is not waiting'); reviews.discard(dir); console.log(`${c.g('✔')} Discarded. Its folder is kept.`); return null; }
  if (p && p.kind === 'skill') {
    if (!flags.approve) die(`Read ${path.join(path.relative(process.cwd(), dir), 'REPORT.md')} and answer with --approve or --discard`);
    pos[0] = p.skill; flags.apply = dir; await skillLab('improve'); return null;
  }
  const file = path.join(dir, 'run.json');
  if (!fs.existsSync(file)) die('Not a run folder: ' + dir);
  let run; try { run = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { die(`${file} is not valid JSON`); }
  const ask = run.pending || {}; let decision = null;
  if (flags.approve || flags.changes) {
    if (ask.kind !== 'human') die('This run is not waiting for an approval' + (ask.options ? `: use --option "${ask.options.join('" or "')}"` : ''));
    decision = flags.approve ? { approved: true, notes: flags.comment || '' } : { approved: false, notes: flags.changes };
  }
  if (flags.option) {
    if (!ask.options || !ask.options.includes(flags.option)) die(ask.options ? `The options are: ${ask.options.join(' · ')}` : 'This run is not waiting for an option');
    decision = { option: flags.option };
  }
  const s = run.settings || {};
  if (flags.project !== undefined && flags.project !== (s.project || '')) die(s.project ? `This run belongs to the project «${s.project}»` : 'This run does not belong to a project');
  if (s.project) flags.project = s.project;
  const from = { provider: s.provider, model: s.model, 'force-model': s.forceModel, cwd: s.cwd, 'context-dir': s.contextDir, 'inline-context': s.inlineContext, 'write-files': s.writeFiles, 'read-only': s.readOnly };
  Object.keys(from).forEach((k) => { if (flags[k] === undefined && from[k]) flags[k] = from[k]; });
  if (flags.cwd && !fs.existsSync(flags.cwd)) die(`The working folder of that run no longer exists: ${flags.cwd}. Pass --cwd <folder>`);
  const own = reviews.scheduleOf(dir);
  if (own && !flags.scheduled) {
    const why = C.resumeProblem(loadLib().items.find((i) => i.type === 'workflow' && i.id === run.workflow), run); if (why) die(why);
    const interactive = !!process.stdin.isTTY;
    let r; try { r = await schedules.continueRun(own.id, own.runId, ['resume', dir, ...Object.keys(flags).filter((k) => !['input', 'lib', 'runs'].includes(k)).map((k) => flags[k] === true ? '--' + k : `--${k}=${flags[k]}`), '--scheduled'], { interactive }); } catch (e) { die(e.message); }
    process.exit(r.status === 'completed' ? 0 : r.status === 'pending-review' ? 2 : 1);
  }
  try { reviews.lock(dir); } catch (e) { die(e.message); }
  return { dir, run, decision };
}
async function scheduleCommand() {
  const op = pos[0] || 'list'; const id = pos[1];
  const need = () => id || die(`Give the schedule id: node cli/aic.mjs schedule ${op} <id>`);
  const when = (iso) => new Date(iso).toLocaleString();
  const warnings = (list) => list.filter((i) => i.level === 'warn').forEach((i) => console.log(c.y('  ⚠ ' + i.msg)));
  const turnOn = async () => { await schedules.on(id); const s = schedules.info(id); console.log(`${c.g('✔')} ${c.b(id)} is on · next run ${when(s.next)}`); warnings(s.issues); };
  try {
    switch (op) {
      case 'list': {
        const all = schedules.list();
        if (!all.length) { console.log('No schedules yet. Create one with: node cli/aic.mjs schedule add <id> --workflow <id> --cron "0 9 * * 1-5"'); break; }
        const col = { on: c.g, off: c.dim, changed: c.y, broken: c.r };
        all.forEach((s) => {
          if (!s.schedule) { console.log(`${c.b(s.id)}  ${c.r(s.error)}`); return; }
          const last = s.history[0];
          console.log(`${c.b(s.id)}  ${col[s.state](s.state)}${s.running ? c.m(' · running') : ''}  ${s.schedule.workflow || s.schedule.action + ' ' + s.schedule.skill} · ${s.schedule.cron} ${c.dim('(' + D.describeCron(s.schedule.cron) + ')')}`);
          console.log(c.dim(`    ${s.next ? 'next ' + when(s.next) + ' · ' : ''}${last ? 'last ' + when(last.startedAt) + ' · ' + last.status : 'never run'}`));
          if (s.state === 'changed') console.log(c.y(`    Its file changed after it was turned on, so it will not run. Review it, then: node cli/aic.mjs schedule on ${s.id}`));
          if (s.state === 'broken') console.log(c.y(`    The Node.js it uses was removed. Fix it with: node cli/aic.mjs schedule on ${s.id}`));
          s.issues.filter((i) => i.level === 'error').forEach((i) => console.log(c.r('    ✖ ' + i.msg)));
        });
        break;
      }
      case 'add': {
        need();
        ['workflow', 'skill', 'action', 'cron', 'provider', 'name', 'model', 'judge-model', 'cwd', 'max-minutes', 'notify'].forEach((k) => { if (flags[k] === true) die(`--${k} needs a value`); });
        const inputs = {};
        // Paths are stored absolute: the run does not start in this folder
        flags.input.forEach((kv) => { const [k, v] = String(kv).split(/=(.*)/s); inputs[k] = String(v || '').startsWith('@') ? '@' + path.resolve(v.slice(1)) : v; });
        schedules.save(id, { name: flags.name || id, workflow: flags.workflow, skill: flags.skill, action: flags.action, cron: flags.cron, inputs, provider: flags.provider, model: flags.model, forceModel: !!flags['force-model'], judgeModel: flags['judge-model'],
          cwd: flags.cwd ? path.resolve(flags.cwd) : undefined, autoApprove: !!flags['auto-approve'], maxMinutes: flags['max-minutes'], notify: flags.notify });
        console.log(`${c.g('✔')} Saved in ${path.relative(process.cwd(), schedules.fileOf(id))}`);
        await turnOn();
        break;
      }
      case 'on': need(); await turnOn(); break;
      case 'off': need(); schedules.read(id); await schedules.off(id); console.log(`${c.g('✔')} ${id} is off. Its file stays in the library.`); break;
      case 'delete': need(); await schedules.remove(id); console.log(`${c.g('✔')} ${id} deleted. The results of its runs stay in runs/schedules/${id}/`); break;
      case 'run': {
        need();
        if (!flags.wait) { schedules.runNow(id); console.log(`${c.g('✔')} Started. See the result with: node cli/aic.mjs schedule log ${id}`); break; }
        schedules.read(id);
        const r = await schedules.exec(id);
        console.log(`${r.status}${r.detail ? ': ' + r.detail : ''}`);
        process.exit(r.status === 'completed' ? 0 : r.status === 'pending-review' ? 2 : 1);
        break;
      }
      case 'log': {
        need(); schedules.read(id);
        const r = schedules.running(id); if (r) console.log(c.m('Running since ' + when(r.startedAt)));
        const last = r ? { id: r.runId, status: 'running', startedAt: r.startedAt } : schedules.history(id, 1)[0];
        if (!last) { console.log('It has not run yet.'); break; }
        const res = schedules.result(id, last.id);
        console.log(`${res.log}\n${c.b(last.status)}${last.detail ? ' · ' + last.detail : ''} · ${when(last.startedAt)}${res.log ? ' · ' + path.relative(process.cwd(), res.folder) : ''}`);
        break;
      }
      case 'exec': need(); await schedules.exec(id, { hash: flags.hash }); break; // what launchd calls
      default: die('Unknown action: ' + op + ' (list|add|on|off|delete|run|log)');
    }
  } catch (e) { die(e.message); }
}

/* ---------------- skill evaluation and improvement loop ---------------- */
/** Writes the skill and its bundle; refuses a version that breaks the library format. */
function saveSkill(lib, next) {
  next.updated = C.today();
  const errors = C.lint({ config: lib.config, items: lib.items.map((i) => (i.type === 'skill' && i.id === next.id ? next : i)) }).filter((i) => i.level === 'error' && i.type === 'skill' && i.id === next.id);
  if (errors.length) die('The new version does not pass lint and was not saved:\n  ' + errors.map((e) => e.msg).join('\n  '));
  const file = C.itemToFile(next);
  writeOut(LIB_DIR, file.path, file.content);
  fs.writeFileSync(path.join(LIB_DIR, 'library.bundle.js'), C.serializeBundle(loadCommon(), allProjects()));
  console.log(c.g('✔') + ` ${path.relative(process.cwd(), path.join(LIB_DIR, file.path))} saved${next.version ? ' · version ' + next.version : ''}`);
}
async function skillLab(mode) {
  const lib = loadLib();
  const skill = lib.items.find((i) => i.type === 'skill' && i.id === pos[0]) || die('Skill not found: ' + (pos[0] || '(give an id)') + '. Use: node cli/aic.mjs list skill');
  const valued = ['provider', 'model', 'judge-model', 'target', 'repeat', 'max-rounds', 'patience', 'max-calls', 'concurrency', 'runs', 'apply'];
  valued.forEach((k) => { if (flags[k] === true) die(`--${k} needs a value`); });

  if (mode === 'improve' && flags.apply) {
    const file = path.join(path.resolve(flags.apply), 'result.json');
    if (!fs.existsSync(file)) die('Not an improvement run: ' + file);
    const r = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (r.kind !== 'improvement' || r.skillId !== skill.id) die(`That run is not an improvement of «${skill.id}»`);
    if (!r.accepted) die('That run has no proposal: ' + r.reason);
    if (skill.body.trim() !== r.originalBody.trim()) die('The skill changed after that run. Launch the loop again so the proposal starts from the current version.');
    await saveSkill(lib, E.applyBody(skill, r.best.body));
    const dir = path.resolve(flags.apply);
    if (reviews.pending(dir)) { reviews.clear(dir); const own = reviews.scheduleOf(dir); if (own) schedules.setStatus(own.id, own.runId, 'completed'); }
    return;
  }

  const provider = flags.provider || die('Choose the AI: --provider claude-code|copilot|codex|anthropic|openai|azure|ollama');
  if (provider === 'manual') die('Evaluations make many calls: use a provider other than manual');
  const judgeModel = flags['judge-model'] || flags.model || '';
  const llm = (composed) => callProvider(provider, composed.role === 'run' ? flags.model || '' : judgeModel, composed, {}, { isolated: true });

  const suiteFile = path.join(LIB_DIR, 'skills', skill.id, E.SUITE_PATH);
  let suite = E.suiteOf(skill);
  if (flags.generate) {
    if (suite) die(`The skill already has cases: ${path.relative(process.cwd(), suiteFile)}. Edit or delete that file first.`);
    console.log(c.dim('Drafting the cases…'));
    suite = E.parseSuite(await llm(E.suitePrompt(skill, Number(flags.generate) || 8)));
    writeOut(LIB_DIR, `skills/${skill.id}/${E.SUITE_PATH}`, E.suiteText(suite));
    console.log(`${c.g('✔')} ${suite.cases.length} cases → ${path.relative(process.cwd(), suiteFile)}\n  Review them before trusting a score: they decide what «better» means. Then run the command again without --generate.`);
    return;
  }
  if (!suite) die(`«${skill.id}» has no evaluation cases. Draft them with: node cli/aic.mjs eval ${skill.id} --provider ${provider} --generate`);
  const issues = E.validateSuite(suite);
  const errors = issues.filter((i) => i.level === 'error');
  if (errors.length) die('The cases have errors:\n  ' + errors.map((e) => e.msg).join('\n  '));
  issues.forEach((i) => console.log(c.y('⚠ ' + i.msg)));
  if (C.skillResources(skill, '').length) console.log(c.y('⚠ Only SKILL.md is evaluated: the other files of the skill are not sent to the AI.'));

  const opts = { target: flags.target, repeat: flags.repeat, maxRounds: flags['max-rounds'], patience: flags.patience, maxCalls: flags['max-calls'], concurrency: flags.concurrency };
  const est = E.estimateCalls(suite, Object.fromEntries(Object.entries(opts).filter((x) => x[1] !== undefined).map(([k, v]) => [k, Number(v)])));
  const runDir = path.join(path.resolve(flags.runs || path.join(ROOT, 'runs')), `${new Date().toISOString().replace(/[:.]/g, '-')}-${mode}-${skill.id}`);
  const save = (r) => {
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(runDir, 'result.json'), JSON.stringify(r, null, 2));
    fs.writeFileSync(path.join(runDir, 'REPORT.md'), E.report(r));
  };
  console.log(`\n${c.b((mode === 'eval' ? '🧪 Evaluate · ' : '🔁 Improve · ') + skill.name)} ${c.dim(`· ${provider}${flags.model ? ' · model ' + flags.model : ''}${judgeModel ? ' · judge ' + judgeModel : ''} · ${mode === 'eval' ? est.evaluate : 'up to ' + est.loopMax} AI calls`)}`);
  const hooks = {
    llm,
    onEvent: (type, d) => {
      if (type === 'phase') console.log(`\n${c.m('◆')} ${d.text}`);
      if (type === 'case') console.log(`  ${d.score === 100 ? c.g('✔') : c.y('●')} ${d.id} ${c.dim('· ' + d.score)}`);
      if (type === 'round') { console.log(`  ${c.b(d.round.score + ' / 100')} ${d.round.n ? (d.round.kept ? c.g('better: kept') : c.dim('not better: discarded')) + c.dim(' · ' + d.round.summary) : ''}`); save(d.result); }
    }
  };
  const rel = (f) => path.relative(process.cwd(), f) || '.';

  if (mode === 'eval') {
    const r = await E.evaluateSkill(skill, suite, opts, hooks);
    save(r);
    const ok = r.skill.score >= r.target;
    console.log(`\n${ok ? c.g('✔') : c.r('✖')} ${c.b(r.skill.score + ' / 100')} with the skill · ${r.baseline.score} without it · target ${r.target} · ${r.calls} AI calls · report: ${rel(path.join(runDir, 'REPORT.md'))}`);
    if (r.skill.score <= r.baseline.score) console.log(c.y('⚠ The skill does not improve these cases over working without it.'));
    process.exit(ok ? 0 : 1);
  }

  const r = await E.improveSkill(skill, suite, opts, hooks);
  save(r);
  console.log(`\n${c.b(E.STATUS_TEXT[r.status])} · ${r.reason}`);
  if (r.rounds.length) console.log(`  ${r.rounds[0].score} → ${r.best.score}${r.holdout ? ` · holdout ${r.holdout.before} → ${r.holdout.after}` : ''} · ${r.calls} AI calls · report: ${rel(path.join(runDir, 'REPORT.md'))}`);
  if (!r.accepted) process.exit(r.status === 'target' ? 0 : 1);
  E.lineDiff(r.originalBody, r.best.body).filter((d) => d.op !== ' ').forEach((d) => console.log(d.op === '+' ? c.g('+ ' + d.text) : c.r('- ' + d.text)));
  let yes = !!flags['auto-approve'];
  if (!yes) {
    const line = await askLine(c.cy('\nSave this version? [y]es / [N]o: '));
    if (line === null) {
      reviews.mark(runDir, { at: '1', name: 'Improve ' + skill.name, kind: 'skill', skill: skill.id, title: 'Save the improved skill', instructions: '', since: new Date().toISOString() });
      console.log(c.y(`\n⏸ Waiting for a person. To save it: node cli/aic.mjs improve ${skill.id} --apply ${rel(runDir)}`));
      process.exit(2);
    }
    yes = /^y/i.test(line.trim());
  }
  if (rl) rl.close();
  if (!yes) { console.log('Not saved.'); return; }
  saveSkill(lib, E.applyBody(skill, r.best.body));
}

/* ---------------- serve: app + local Copilot CLI bridge ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function serve() {
  const port = Number(flags.port) || 4317;
  const defCwd = path.resolve(flags.cwd || process.cwd());
  if (!fs.existsSync(defCwd) || !fs.statSync(defCwd).isDirectory()) die(`Working folder not found: ${defCwd}. Pass --cwd <your repository> or leave it out to use the current folder.`);
  const origins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const readBody = (req) => new Promise((resolve, reject) => {
    let b = ''; req.setEncoding('utf8');
    req.on('data', (d) => { b += d; if (b.length > 16 * 1024 * 1024) { reject(new Error('Body too large')); req.destroy(); } });
    req.on('end', () => resolve(b)); req.on('error', reject);
  });
  const versions = {};
  const cliVersion = (kind) => kind in versions ? Promise.resolve(versions[kind]) : new Promise((resolve) => {
    const p = spawn(AGENT_CLIS[kind].bin(), ['--version'], { env: agentEnv(kind), stdio: ['ignore', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', (d) => { out += d; });
    const done = (v) => { versions[kind] = v; resolve(v); };
    p.on('error', () => done(null));
    p.on('close', (code) => done(code === 0 ? out.split('\n')[0].trim() : null));
  });
  const allVersions = async () => Object.fromEntries(await Promise.all(Object.keys(AGENT_CLIS).map(async (k) => [k, await cliVersion(k)])));

  const server = http.createServer(async (req, res) => {
    // Only this origin may use the bridge: blocks DNS rebinding and other websites calling localhost
    if (!hosts.has(req.headers.host || '')) return json(res, 403, { error: 'Forbidden host' });
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) {
      if (req.headers.origin && !origins.has(req.headers.origin)) return json(res, 403, { error: 'Forbidden origin' });
      if (url.pathname === '/api/bridge' && req.method === 'GET') {
        const clis = await allVersions();
        return json(res, 200, { ok: true, cwd: defCwd, clis, copilot: clis.copilot, usesApiKeys: !!flags['use-api-keys'] });
      }
      // Runs waiting for a person: the page sends which one and the decision; the run continues with its own saved settings
      if (url.pathname === '/api/reviews') {
        try {
          if (req.method === 'GET') { const key = url.searchParams.get('key'); return json(res, 200, key ? reviews.get(key) : { items: reviews.list() }); }
          if (req.method !== 'POST' || !String(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { error: 'JSON required' });
          const body = JSON.parse(await readBody(req));
          reviews.decide(String(body.key || ''), body, { libDir: LIB_DIR, extra: Object.keys(flags).filter((k) => /^(claude|copilot|codex)-(bin|args)$/.test(k) || k === 'use-api-keys').map((k) => flags[k] === true ? '--' + k : `--${k}=${flags[k]}`) });
          console.log(c.m('🧑') + ` review ${body.action} ` + c.b(String(body.key)));
          return json(res, 200, { ok: true });
        } catch (e) { return json(res, 400, { error: e.message }); }
      }
      // Schedules: the page sends ids and settings, never commands; everything is validated against this server's library
      if (url.pathname === '/api/schedules' || url.pathname === '/api/schedules/result') {
        try {
          if (req.method === 'GET' && url.pathname.endsWith('/result')) return json(res, 200, schedules.result(url.searchParams.get('id'), url.searchParams.get('run')));
          if (req.method === 'GET') return json(res, 200, { supported: schedules.launchd, items: schedules.list() });
          if (req.method !== 'POST' || !String(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { error: 'JSON required' });
          const body = JSON.parse(await readBody(req)); const id = String(body.id || '');
          if (body.action === 'save') { schedules.save(id, body.schedule, { overwrite: body.overwrite === true }); if (body.on) await schedules.on(id); }
          else if (body.action === 'on') await schedules.on(id);
          else if (body.action === 'off') { schedules.read(id); await schedules.off(id); }
          else if (body.action === 'run') schedules.runNow(id);
          else if (body.action === 'delete') await schedules.remove(id);
          else return json(res, 400, { error: 'Unknown action' });
          console.log(c.m('◷') + ` schedule ${body.action} ` + c.b(id));
          return json(res, 200, { ok: true, item: body.action === 'delete' ? null : schedules.info(id) });
        } catch (e) { return json(res, 400, { error: e.message }); }
      }
      // Changes in projects/ from the app when it has no folder connected
      const change = { '/api/projects': [createProject, 'project created'], '/api/projects/edit': [updateProject, 'project edited'], '/api/projects/share': [shareItem, 'item shared'] }[url.pathname];
      if (change) {
        try {
          if (req.method !== 'POST' || !String(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { error: 'JSON required' });
          const id = change[0](JSON.parse(await readBody(req)));
          fs.writeFileSync(path.join(LIB_DIR, 'library.bundle.js'), C.serializeBundle(loadCommon(), allProjects()));
          console.log(c.m('👥') + ` ${change[1]} ` + c.b(id));
          return json(res, 200, { ok: true, id });
        } catch (e) { return json(res, 400, { error: e.message }); }
      }
      // Folder browser for the per-run working folder: lists subfolder names only (no files, no contents)
      if (url.pathname === '/api/dirs' && req.method === 'GET') {
        const dir = path.resolve(defCwd, url.searchParams.get('path') || '.');
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return json(res, 400, { error: 'Cannot open folder: ' + dir }); }
        const showHidden = url.searchParams.get('hidden') === '1';
        const dirs = entries.filter((e) => e.isDirectory() && (showHidden || !e.name.startsWith('.')) && e.name !== 'node_modules')
          .map((e) => e.name).sort((a, b) => a.localeCompare(b));
        const parent = path.dirname(dir);
        return json(res, 200, { path: dir, parent: parent !== dir ? parent : null, home: os.homedir(), defCwd, isRepo: fs.existsSync(path.join(dir, '.git')), dirs });
      }
      // Check nodes: the page names a saved workflow and node; the command is read from this server's library, never sent by the page
      if (url.pathname === '/api/check' && req.method === 'POST') {
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { error: 'JSON required' });
        let body;
        try { body = JSON.parse(await readBody(req)); } catch (e) { return json(res, 400, { error: 'Invalid JSON' }); }
        let lib; try { lib = libOf(body.project); } catch (e) { return json(res, 400, { error: e.message }); }
        const wf = lib.items.find((i) => i.type === 'workflow' && i.id === String(body.workflow || ''));
        const node = wf && wf.nodes.find((n) => n.id === String(body.node || '') && n.type === 'check');
        if (!node || !String(node.command || '').trim()) return json(res, 404, { error: `Check «${body.node}» of workflow «${body.workflow}» not found in ${path.relative(process.cwd(), LIB_DIR) || 'library'}. Save the workflow first.` });
        const cwd = path.resolve(defCwd, String(body.cwd || '.'));
        if (!fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) return json(res, 400, { error: 'Working folder not found: ' + cwd });
        const timeout = /^\d+$/.test(String(node.timeout || '')) ? Number(node.timeout) : C.CHECK_TIMEOUT;
        console.log(c.m('✔') + ' ' + c.b(String(node.title || 'Check')) + c.dim(` in ${cwd}`) + '\n  ' + c.cy('$ ' + node.command));
        res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
        res.write(JSON.stringify({ type: 'log', kind: 'tool', text: '$ ' + node.command }) + '\n');
        let finished = false;
        const t0 = Date.now();
        const job = runCheckCommand(node.command, { cwd, timeout, files: body.files, inputs: body.inputs, projectDir: projectDirOf(body.project), onLine: (l) => { if (!res.writableEnded) res.write(JSON.stringify({ type: 'log', kind: 'info', text: clip(l, 300) }) + '\n'); } });
        res.on('close', () => { if (!finished) { job.kill(); console.log(c.y('  ⏹ cancelled by the app')); } });
        job.promise.then((r) => {
          finished = true;
          console.log((r.code === 0 ? c.g('  ✔ pass') : c.r('  ✖ fail')) + c.dim(` · exit ${r.code} · ${((Date.now() - t0) / 1000).toFixed(1)}s`));
          res.end(JSON.stringify({ type: 'done', code: r.code, output: r.output, timedOut: r.timedOut, command: node.command }) + '\n');
        }, (e) => { finished = true; res.end(JSON.stringify({ type: 'error', error: e.message }) + '\n'); });
        return;
      }
      if ((url.pathname === '/api/agent' || url.pathname === '/api/copilot') && req.method === 'POST') {
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { error: 'JSON required' });
        let body;
        try { body = JSON.parse(await readBody(req)); } catch (e) { return json(res, 400, { error: 'Invalid JSON' }); }
        const kind = url.pathname === '/api/copilot' ? 'copilot' : String(body.cli || '');
        if (!AGENT_CLIS[kind]) return json(res, 400, { error: 'Unknown CLI: ' + kind });
        // isolated (skill evaluations): no tools and an empty folder, so the repository cannot influence the answer
        const isolated = !!body.isolated;
        const workDir = path.resolve(defCwd, String(body.cwd || '.'));
        if (!isolated && (!fs.existsSync(workDir) || !fs.statSync(workDir).isDirectory())) return json(res, 400, { error: 'Working folder not found: ' + workDir });
        if (!String(body.prompt || '').trim()) return json(res, 400, { error: 'Empty prompt' });
        // Hooks come by id and are read from this server's library: the page never sends scripts to run
        const ids = Array.isArray(body.hooks) ? body.hooks.map(String) : [];
        let hooks; try { hooks = libHooks(ids, libOf(body.project)); } catch (e) { return json(res, 400, { error: e.message }); }
        const atts = (Array.isArray(body.attachments) ? body.attachments : []).filter((a) => a && typeof a === 'object' && typeof a.data === 'string')
          .map((a) => C.attachment(String(a.path || 'file'), Math.floor(a.data.length * 3 / 4), a.data, a.mime ? String(a.mime) : undefined));
        const lim = C.limitAttachments(atts);
        if (lim.skipped.length) return json(res, 413, { error: 'Attachments too large: ' + lim.skipped.join(', ') });
        const inv = agentInvocation(kind, { system: body.system ? String(body.system) : '', prompt: String(body.prompt), model: body.model ? String(body.model) : '', allowAll: !!body.allowAllTools && !isolated, hooks, attachments: lim.attachments });
        const cwd = isolated ? fs.mkdtempSync(path.join(os.tmpdir(), 'aic-eval-')) : workDir;
        const unknown = ids.filter((id) => !hooks.some((hk) => hk.id === id));
        if (unknown.length) inv.notes.push({ kind: 'warn', text: `hooks not found in ${path.relative(process.cwd(), LIB_DIR) || 'library'}: ${unknown.join(', ')} (the bridge only runs hooks from its own library)` });
        const t0 = Date.now();
        console.log(c.m('◆') + ' ' + c.b(String(body.title || 'step')) + c.dim(` · ${AGENT_CLIS[kind].label} in ${isolated ? 'an empty folder' : cwd}${body.allowAllTools && !isolated ? ' · all tools allowed' : ''}`));
        const termLog = logAgentEvent(t0);
        const stream = !!body.stream;
        // stream: NDJSON events ({type:'log'}…) and a final {type:'done', output} or {type:'error', error}
        // Headers first: runAgent emits its start notes (guardrails…) synchronously
        if (stream) res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
        const run = runAgent(kind, inv, { cwd, onEvent: (e) => { termLog(e); if (stream && !res.writableEnded) res.write(JSON.stringify(e) + '\n'); } });
        let done = false;
        res.on('close', () => { if (!done) { run.kill(); console.log(c.y('  ⏹ cancelled by the app')); } });
        const finish = (ok, payload) => {
          done = true; inv.cleanup();
          if (isolated) fs.rmSync(cwd, { recursive: true, force: true });
          const secs = ((Date.now() - t0) / 1000).toFixed(1);
          console.log(ok ? c.g('  ✔') + c.dim(` ${secs}s`) : c.r('  ✖ ') + c.dim(clip(payload, 200)));
          if (stream) res.end(JSON.stringify(ok ? { type: 'done', output: payload } : { type: 'error', error: payload }) + '\n');
          else if (ok) json(res, 200, { output: payload });
          else json(res, 502, { error: payload });
        };
        run.promise.then((out) => finish(true, out), (e) => finish(false, e.message));
        return;
      }
      return json(res, 404, { error: 'Not found' });
    }
    // The bundle is built on the fly: the app shows what is on disk, also projects just created with the CLI
    if (url.pathname === '/library/library.bundle.js') {
      try {
        const text = C.serializeBundle(loadCommon(), allProjects());
        res.writeHead(200, { 'content-type': MIME['.js'] || 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' });
        return res.end(text);
      } catch (e) { console.error(c.y('⚠ bundle: ' + e.message)); /* serve the saved one */ }
    }
    // static files
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(ROOT, '.' + rel);
    if (!file.startsWith(ROOT + path.sep) || file.split(path.sep).includes('.git')) { res.writeHead(403); return res.end('Forbidden'); }
    fs.readFile(file, (e, data) => {
      if (e) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(data);
    });
  });
  server.listen(port, '127.0.0.1', async () => {
    const v = await allVersions();
    console.log(`\n${c.b('AI Center')} → ${c.cy(`http://localhost:${port}`)}  ${c.dim('· working folder ' + defCwd)}`);
    Object.keys(AGENT_CLIS).forEach((k) => console.log(c.dim(`  ${AGENT_CLIS[k].label.padEnd(19)} `) + (v[k] ? c.g(v[k]) : c.dim('not found · ' + AGENT_CLIS[k].install))));
    console.log(c.dim(`  ${flags['use-api-keys'] ? 'API keys in the environment are passed through (may be billed)' : 'Subscription login only: API keys in the environment are not passed to the CLIs'} · Ctrl+C to stop.\n`));
  });
}
main().catch((e) => { console.error(c.r('✖ ' + (e.stack || e.message))); process.exit(1); });
