#!/usr/bin/env node
// Checks AI-COS envelopes (knowledge/aicos-contract.md): node validate-contract.mjs <file or folder…>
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
      if (v.id || v.basis || v.evidence) entities.push([v, v.id || where]);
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
    if (x.parent && !ids.has(x.parent) && !known.has(x.parent)) out.push(`${name}: the parent ${x.parent} is not in data nor in the other files checked of this client`);
  });
  [['sources', e.sources], ['evidence', e.evidence], ['assumptions', e.assumptions], ['missing', e.missing]].forEach(([k, l]) => {
    const seen = new Set();
    l.forEach((x) => { if (!isObject(x) || !x.id) out.push(`${k}: an entry has no id`); else if (seen.has(x.id)) out.push(`${k}: ${x.id} is repeated`); else seen.add(x.id); });
  });
  const flow = e.data.flow;
  if (flow) out.push(...checkFlow(flow));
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
export function checkFiles(paths) {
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
  // A process map points to a department that the department map defines: check after reading them all
  found.forEach(([r, data]) => { r.problems = checkEnvelope(data, ids.get(data.client_id)); });
  if (clients.size > 1) results.push({ file: '(all)', problems: [`Several clients mixed: ${[...clients].join(', ')}`] });
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (!args.length) { console.error('Usage: node validate-contract.mjs <file or folder…>'); process.exit(2); }
  const results = checkFiles(args);
  if (!results.length) { console.error('No AI-COS envelopes found'); process.exit(2); }
  results.forEach((r) => { console.log(`${r.problems.length ? '✖' : '✔'} ${r.file}${r.status ? ' · ' + r.status : ''}`); r.problems.forEach((p) => console.log('    ' + p)); });
  process.exit(results.some((r) => r.problems.length) ? 1 : 0);
}
