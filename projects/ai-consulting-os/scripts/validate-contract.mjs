#!/usr/bin/env node
// Checks AI-COS envelopes (knowledge/aicos-contract.md): node validate-contract.mjs <file or folder…> [--known <folder>] [--step <step>]
// --known: earlier results, only to know their ids · --step: checks only the envelopes of that step of the workflow
// Exit code: 0 correct · 1 errors · 2 nothing to check
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LISTS = ['sources', 'evidence', 'assumptions', 'missing', 'recommendations', 'risks', 'next_actions', 'limitations'];
const ONE_OF = { status: ['complete', 'partial', 'blocked'], level: ['high', 'medium', 'low'], classification: ['public', 'internal', 'confidential', 'restricted'] };
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

const idsIn = (v) => Array.isArray(v) ? v.flatMap(idsIn) : isObject(v) ? [...(v.id ? [v.id] : []), ...Object.values(v).flatMap(idsIn)] : [];

/** Problems of one envelope, as texts. `known`: ids defined in other envelopes of the same client. */
export function checkEnvelope(e, known = new Set()) {
  const out = [];
  if (!isObject(e)) return ['It is not a JSON object'];
  if (e.contract !== 'aicos/1.0') out.push('contract must be "aicos/1.0"');
  ['client_id', 'workflow', 'step', 'agent', 'summary'].forEach((k) => { if (typeof e[k] !== 'string' || !e[k].trim()) out.push(`${k} is missing`); });
  if (!ONE_OF.status.includes(e.status)) out.push(`status must be ${ONE_OF.status.join(', ')}`);
  if (!isObject(e.data)) out.push('data must be an object');
  if (!isObject(e.confidence) || !ONE_OF.level.includes(e.confidence.level)) out.push('confidence.level must be high, medium or low');
  if (!isObject(e.review) || typeof e.review.required !== 'boolean') out.push('review.required must be true or false');
  LISTS.forEach((k) => { if (!Array.isArray(e[k])) out.push(`${k} must be a list`); });
  if (out.length) return out;

  if (e.status === 'blocked' && !e.missing.length) out.push('blocked, but missing does not say what is needed');
  const sources = new Set(e.sources.map((s) => s.id));
  e.sources.forEach((s) => { if (!ONE_OF.classification.includes(s.classification)) out.push(`${s.id}: unknown classification`); });
  e.evidence.forEach((v) => {
    if (!sources.has(v.source)) out.push(`${v.id}: its source ${v.source} is not in sources`);
    if (!String(v.quote || '').trim()) out.push(`${v.id}: no quote`);
    if (!String(v.locator || '').trim()) out.push(`${v.id}: no locator`);
  });
  const evidence = new Set(e.evidence.map((v) => v.id));
  const entities = [];
  const walk = (v, where) => {
    if (Array.isArray(v)) v.forEach((x) => walk(x, where));
    else if (isObject(v)) {
      if (v.id || 'basis' in v || v.evidence) entities.push([v, v.id || (v.task || v.role ? `${where} of ${v.task || v.role}` : where)]);
      Object.keys(v).forEach((k) => { if (k !== 'evidence') walk(v[k], k); });
    }
  };
  walk(e.data, 'data');
  e.risks.forEach((r) => { if (isObject(r)) entities.push([r, r.id || 'risk']); });
  const ids = new Set(entities.filter(([x]) => x.id).map(([x]) => x.id));
  entities.forEach(([x, name]) => {
    if ('basis' in x && !['fact', 'reported', 'hypothesis'].includes(x.basis)) out.push(`${name}: basis must be fact, reported or hypothesis`);
    const refs = Array.isArray(x.evidence) ? x.evidence : [];
    if (['fact', 'reported'].includes(x.basis) && !refs.length) out.push(`${name}: ${x.basis === 'fact' ? 'a fact' : 'a reported statement'} without evidence`);
    refs.forEach((r) => { if (!evidence.has(r)) out.push(`${name}: the evidence ${r} does not exist`); });
    // With several process maps, ids carry their process in front: pro-02/TSK-01
    const parent = String(x.parent || '').replace(/^[a-z][a-z0-9-]*\//, '');
    if (x.parent && !ids.has(x.parent) && !known.has(x.parent) && !ids.has(parent) && !known.has(parent)) out.push(`${name}: the parent ${x.parent} is not in data nor in the other files checked of this client`);
  });
  [['sources', e.sources], ['evidence', e.evidence], ['assumptions', e.assumptions], ['missing', e.missing]].forEach(([k, l]) => {
    const seen = new Set();
    l.forEach((x) => { if (!isObject(x) || !x.id) out.push(`${k}: an entry has no id`); else if (seen.has(x.id)) out.push(`${k}: ${x.id} is repeated`); else seen.add(x.id); });
  });
  out.push(...checkFigures(e.data));
  const flow = e.data.flow;
  if (flow) out.push(...checkFlow(flow));
  return out;
}

const near = (a, b, margin) => typeof a === 'number' && Math.abs(a - b) <= Math.max(margin, Math.abs(b) * 0.01);
const list = (v) => (Array.isArray(v) ? v.filter(isObject) : []);
const range = (v) => isObject(v) && typeof v.min === 'number' && typeof v.max === 'number';
const DECISIONS = ['candidate', 'measure_first', 'review_risk_first', 'later'];

/** Repeats the calculations of time, capacity and priority: an AI can get them wrong. */
export function checkFigures(data) {
  const out = [];
  list(data.time).forEach((t) => {
    const name = `time of ${t.task}`; const h = t.hours_per_period; const m = t.minutes_per_case; const v = isObject(t.volume) ? t.volume.value : null;
    if (!['measured', 'stated', 'unknown'].includes(t.source_kind)) out.push(`${name}: source_kind must be measured, stated or unknown`);
    if (!range(h)) return;
    if (!range(m) || typeof v !== 'number') out.push(`${name}: hours without volume and minutes`);
    else ['min', 'max'].forEach((k) => { if (!near(h[k], v * m[k] / 60, 0.1)) out.push(`${name}: ${k} hours should be ${+(v * m[k] / 60).toFixed(1)}, not ${h[k]}`); });
  });
  list(data.capacity).forEach((c) => {
    const l = c.load_percent; const n = c.hours_needed; const a = c.hours_available;
    if (!range(l)) return;
    if (!range(n) || !range(a) || !a.min || !a.max) { out.push(`capacity of ${c.role}: a load without needed and available hours`); return; }
    [['min', n.min / a.max], ['max', n.max / a.min]].forEach(([k, r]) => { if (!near(l[k], r * 100, 1)) out.push(`capacity of ${c.role}: ${k} load should be ${Math.round(r * 100)}%, not ${l[k]}%`); });
  });
  list(data.task_classes).forEach((t) => { if (!['eliminate', 'standardize', 'automate', 'ai_assist', 'human'].includes(t.class)) out.push(`class of ${t.task}: unknown class ${t.class}`); });
  const ranked = [];
  list(data.opportunities).forEach((o) => {
    if (!Array.isArray(o.addresses) || !o.addresses.length) out.push(`${o.id}: it is not linked to a problem, bottleneck or objective`);
    if (o.type === 'ai' && !o.simpler_option) out.push(`${o.id}: type ai without a simpler option`);
    const p = o.priority; if (!isObject(p)) return;
    const [value, feasibility, confidence, risk] = ['value', 'feasibility', 'confidence', 'risk'].map((k) => (isObject(p[k]) ? p[k].level : null));
    if (![value, feasibility, confidence, risk].every((x) => [1, 2, 3].includes(x))) { out.push(`${o.id}: each level must be 1, 2 or 3`); return; }
    const score = value * feasibility * confidence;
    const decision = risk === 3 ? 'review_risk_first' : confidence === 1 ? 'measure_first' : value >= 2 && feasibility >= 2 ? 'candidate' : 'later';
    if (p.score !== score) out.push(`${o.id}: the score should be ${score}, not ${p.score}`);
    if (p.decision !== decision) out.push(`${o.id}: with these levels the decision is ${decision}, not ${p.decision}`);
    ranked.push({ id: o.id, rank: p.rank, group: DECISIONS.indexOf(decision), score });
  });
  if (new Set(ranked.map((r) => r.rank)).size !== ranked.length) out.push('opportunities: repeated or missing ranks');
  ranked.sort((a, b) => a.rank - b.rank).forEach((r, i) => { const before = ranked[i - 1]; if (before && (before.group > r.group || (before.group === r.group && before.score < r.score))) out.push(`opportunities: ${r.id} should be ranked before ${before.id}`); });
  return out;
}

/** Problems of data.flow: references, decisions and dead ends. */
export function checkFlow(f) {
  if (!isObject(f) || !['lanes', 'nodes', 'edges'].every((k) => Array.isArray(f[k]))) return ['flow needs lanes, nodes and edges'];
  const out = [];
  const nodes = new Map(f.nodes.map((n) => [n.id, n])); const lanes = new Set(f.lanes.map((l) => l.id));
  if (nodes.size !== f.nodes.length) out.push('flow: repeated node ids');
  f.nodes.forEach((n) => {
    if (!['start', 'end', 'task', 'exclusive', 'parallel', 'wait'].includes(n.type)) out.push(`flow: ${n.id} has an unknown type`);
    if (!lanes.has(n.lane)) out.push(`flow: ${n.id} is in a lane that does not exist`);
  });
  const good = f.edges.filter((e) => { const ok = nodes.has(e.from) && nodes.has(e.to); if (!ok) out.push(`flow: the edge ${e.from} → ${e.to} points to a missing node`); return ok; });
  const reach = (from, a, b) => { const seen = new Set(from); const q = [...from]; while (q.length) { const id = q.pop(); good.forEach((e) => { if (e[a] === id && !seen.has(e[b])) { seen.add(e[b]); q.push(e[b]); } }); } return seen; };
  const of = (t) => f.nodes.filter((n) => n.type === t).map((n) => n.id);
  if (!of('start').length || !of('end').length) out.push('flow: it needs a start and an end');
  const fromStart = reach(of('start'), 'from', 'to'); const toEnd = reach(of('end'), 'to', 'from');
  f.nodes.forEach((n) => {
    if (!fromStart.has(n.id)) out.push(`flow: ${n.id} cannot be reached from the start`);
    if (!toEnd.has(n.id)) out.push(`flow: ${n.id} never reaches an end`);
  });
  of('exclusive').forEach((id) => { const o = good.filter((e) => e.from === id); const into = good.filter((e) => e.to === id).length; if ((o.length < 2 && into < 2) || (o.length > 1 && o.some((e) => !e.label))) out.push(`flow: the decision ${id} needs two labelled ways out`); });
  return out;
}

function jsonFiles(p) {
  if (!fs.statSync(p).isDirectory()) return [p];
  return fs.readdirSync(p).sort().flatMap((n) => { const f = path.join(p, n); return fs.statSync(f).isDirectory() ? jsonFiles(f) : n.endsWith('.json') ? [f] : []; });
}

/** Checks files together: besides each one, that they all belong to one client. */
export function checkFiles(paths, { known = [], step = '' } = {}) {
  const results = []; const clients = new Set(); const found = []; const ids = new Map();
  paths.flatMap(jsonFiles).forEach((file) => {
    let data; try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { results.push({ file, problems: ['Invalid JSON: ' + e.message] }); return; }
    if (!isObject(data) || !('contract' in data)) return; // run.json and other files of the platform
    clients.add(data.client_id);
    const r = { file, status: data.status, problems: [] };
    results.push(r); found.push([r, data]);
    if (!ids.has(data.client_id)) ids.set(data.client_id, new Set());
    idsIn(data.data).forEach((id) => ids.get(data.client_id).add(id));
  });
  known.flatMap(jsonFiles).forEach((file) => {
    let data; try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; } // a cut or foreign file only gives no ids
    if (!isObject(data) || !('contract' in data)) return;
    clients.add(data.client_id);
    if (!ids.has(data.client_id)) ids.set(data.client_id, new Set());
    idsIn(data.data).forEach((id) => ids.get(data.client_id).add(id));
  });
  // A process map points to a department that the department map defines: check after reading them all
  found.forEach(([r, data]) => { r.problems = checkEnvelope(data, ids.get(data.client_id)); });
  if (clients.size > 1) results.push({ file: '(all)', problems: [`Several clients mixed: ${[...clients].join(', ')}`] });
  if (!step) return results;
  const wanted = new Set(found.filter(([, data]) => data.step === step).map(([r]) => r)); const read = new Set(found.map(([r]) => r));
  if (!wanted.size) results.push({ file: '(all)', problems: [`No envelope with "step": "${step}"`] });
  return results.filter((r) => wanted.has(r) || !read.has(r)); // unreadable files and mixed clients always count
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2); const known = []; let step = '';
  const take = (flag) => { const i = args.indexOf(flag); return i < 0 ? null : args.splice(i, 2)[1]; };
  for (let k; (k = take('--known'));) known.push(k);
  step = take('--step') || '';
  if (!args.length) { console.error('Usage: node validate-contract.mjs <file or folder…>'); process.exit(2); }
  const results = checkFiles(args, { known, step });
  if (!results.length) { console.error('No AI-COS envelopes found'); process.exit(2); }
  results.forEach((r) => { console.log(`${r.problems.length ? '✖' : '✔'} ${r.file}${r.status ? ' · ' + r.status : ''}`); r.problems.forEach((p) => console.log('    ' + p)); });
  process.exit(results.some((r) => r.problems.length) ? 1 : 0);
}
