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

/** Problems of one envelope, as texts. `known`: ids defined in other envelopes of the same client; `others`: their `data`. */
export function checkEnvelope(e, known = new Set(), others = []) {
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
  out.push(...checkFigures(e.data), ...checkDesign(e.data, others), ...checkDelivery(e.data, others));
  const flow = e.data.flow;
  if (flow) out.push(...checkFlow(flow));
  return out;
}

const near = (a, b, margin) => typeof a === 'number' && Math.abs(a - b) <= Math.max(margin, Math.abs(b) * 0.01);
const list = (v) => (Array.isArray(v) ? v.filter(isObject) : []);
const uniq = (a) => [...new Set(a.filter(Boolean))];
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

const oneOf = (out, name, field, value, allowed) => { if (!allowed.includes(value)) out.push(`${name}: ${field} must be ${allowed.join(', ')}, not ${value}`); };
const YES_NO = ['yes', 'no', 'unknown'];
const bare = (id) => String(id || '').replace(/^[a-z][a-z0-9-]*\//, ''); // pro-02/SOL-01 → SOL-01

/** Applies again the rules of solutions, changes, risks and initiatives. `others`: data of the other results of the client. */
export function checkDesign(data, others = []) {
  const out = [];
  list(data.solutions).forEach((s) => {
    const options = list(s.options); const parts = list(s.parts); const all = [...parts, ...list(s.data)];
    if (options.length < 2 || !options.some((o) => o.kind === 'no_new_technology')) out.push(`${s.id}: it needs at least two options, one of them no_new_technology`);
    if (options.filter((o) => o.chosen === true).length !== 1) out.push(`${s.id}: exactly one option must be chosen`);
    options.forEach((o) => oneOf(out, `${s.id}, option ${o.name}`, 'kind', o.kind, ['no_new_technology', 'process_change', 'automation', 'integration', 'ai']));
    parts.forEach((p) => oneOf(out, `${s.id}, part ${p.name}`, 'kind', p.kind, ['system', 'rule', 'form', 'connection', 'ai', 'role']));
    all.forEach((p) => oneOf(out, `${s.id}, ${p.name || p.what}`, 'exists', p.exists, YES_NO));
    list(s.data).forEach((d) => oneOf(out, `${s.id}, ${d.what}`, 'personal', d.personal, YES_NO));
    if (parts.some((p) => p.kind === 'ai') !== !!isObject(s.ai)) out.push(`${s.id}: a part of kind ai needs the field ai, and the other way round`);
    if (isObject(s.ai) && ![0, 1, 2, 3].includes(s.ai.autonomy)) out.push(`${s.id}: ai.autonomy must be 0, 1, 2 or 3`);
    if (isObject(s.ai) && !list(s.human_control).length) out.push(`${s.id}: it uses AI and no person decides anything`);
    oneOf(out, s.id, 'readiness', s.readiness, ['blocked', 'confirm_first', 'ready_for_pilot']);
    if (s.readiness === 'ready_for_pilot' && all.some((p) => p.exists === 'unknown')) out.push(`${s.id}: with unknown parts or data, readiness is confirm_first`);
  });

  const changes = list(data.changes);
  changes.forEach((c) => {
    oneOf(out, `change of ${c.task}`, 'change', c.change, ['kept', 'changed', 'removed', 'moved', 'new']);
    if (c.change !== 'kept' && !c.solution) out.push(`change of ${c.task}: it does not say which solution causes it`);
  });
  if (changes.length && isObject(data.flow)) {
    const map = others.find((d) => list(d.tasks).length && list(d.processes).some((p) => p.id === data.flow.process));
    const times = (id) => changes.filter((c) => bare(c.task) === id).length;
    if (map) list(map.tasks).forEach((t) => { if (times(t.id) !== 1) out.push(`changes: ${t.id} of the process map must appear once, not ${times(t.id)} times`); });
  }

  const risks = list(data.risk_register);
  risks.forEach((r) => {
    if (![r.likelihood, r.impact].every((x) => [1, 2, 3].includes(x))) { out.push(`${r.id}: likelihood and impact must be 1, 2 or 3`); return; }
    const level = r.likelihood * r.impact; const has = isObject(r.control);
    const decision = level >= 6 ? (has ? 'control_before_pilot' : 'stop') : level >= 3 ? 'control_during_pilot' : 'accept';
    oneOf(out, r.id, 'category', r.category, ['people', 'privacy', 'security', 'legal', 'money', 'operation', 'ai_quality', 'dependency']);
    if (r.level !== level) out.push(`${r.id}: the level should be ${level}, not ${r.level}`);
    if (r.decision !== decision) out.push(`${r.id}: with this level and control the decision is ${decision}, not ${r.decision}`);
    if (has && !r.control.role) out.push(`${r.id}: nobody is responsible for the control`);
    if (level >= 6 && has && r.control.when !== 'before_pilot') out.push(`${r.id}: its control must be in place before_pilot`);
  });
  const verdicts = list(data.verdicts);
  verdicts.forEach((v) => {
    const own = risks.filter((r) => r.parent === v.solution).map((r) => r.decision);
    const verdict = own.includes('stop') ? 'do_not_start' : own.includes('control_before_pilot') || (Array.isArray(v.specialist_review) && v.specialist_review.length) ? 'start_with_conditions' : 'can_start';
    if (v.verdict !== verdict) out.push(`verdict of ${v.solution}: with its risks and questions it is ${verdict}, not ${v.verdict}`);
  });
  if (Array.isArray(data.verdicts)) {
    const designed = uniq([...risks.map((r) => r.parent), ...others.flatMap((d) => list(d.solutions).map((s) => s.id))]);
    designed.forEach((id) => { const n = verdicts.filter((v) => v.solution === id).length; if (n !== 1) out.push(`verdicts: ${id} needs one verdict, not ${n}`); });
  }

  const initiatives = list(data.initiatives); const byId = new Map(initiatives.map((i) => [i.id, i]));
  initiatives.forEach((i) => {
    const c = isObject(i.count) ? [i.count.new_parts, i.count.systems, i.count.roles] : [];
    if (c.length !== 3 || !c.every(Number.isInteger)) out.push(`${i.id}: count needs new_parts, systems and roles`);
    else { const sum = c[0] + c[1] + c[2]; const size = sum <= 3 ? 'small' : sum <= 6 ? 'medium' : 'large'; if (i.size !== size) out.push(`${i.id}: the count adds up to ${sum}, so its size is ${size}, not ${i.size}`); }
    const from = uniq([i.parent, ...(Array.isArray(i.solutions) ? i.solutions : [])].map(bare)).map((id) => others.flatMap((d) => list(d.solutions)).filter((s) => s.id === id));
    if (c.length === 3 && from.length === 1 && from[0].length === 1) { // one solution, and its id is not repeated in another process
      const parts = list(from[0][0].parts); const systems = parts.filter((p) => p.kind === 'system').length; const fresh = parts.filter((p) => p.kind !== 'system' && p.exists !== 'yes').length;
      if (c[0] !== fresh || c[1] !== systems) out.push(`${i.id}: in its design there are ${fresh} new or unknown parts and ${systems} systems, not ${c[0]} and ${c[1]}`);
    }
    if (![1, 2, 3].includes(i.wave)) out.push(`${i.id}: wave must be 1, 2 or 3`);
    (Array.isArray(i.depends_on) ? i.depends_on : []).forEach((d) => {
      const before = byId.get(d);
      if (!before) out.push(`${i.id}: it depends on ${d}, which does not exist`);
      else if (before.wave >= i.wave) out.push(`${i.id}: it must be in a later wave than ${d}`);
    });
  });
  if (initiatives.length) {
    const sorted = initiatives.slice().sort((a, b) => a.order - b.order);
    if (sorted.some((i, n) => i.order !== n + 1)) out.push(`initiatives: order must go from 1 to ${initiatives.length} without repeating`);
    sorted.forEach((i, n) => { if (n && sorted[n - 1].wave > i.wave) out.push(`initiatives: ${i.id} is in an earlier wave than ${sorted[n - 1].id}, so it goes before`); });
    list(data.waves).forEach((w) => {
      const should = initiatives.filter((i) => i.wave === w.wave).map((i) => i.id).sort().join(', '); const is = (Array.isArray(w.initiatives) ? w.initiatives : []).slice().sort().join(', ');
      if (should !== is) out.push(`wave ${w.wave}: its initiatives are ${should || 'none'}, not ${is || 'none'}`);
    });
    initiatives.forEach((i) => { if (!list(data.waves).some((w) => w.wave === i.wave)) out.push(`waves: the wave ${i.wave} of ${i.id} is missing`); });
  }
  if (Array.isArray(data.initiatives)) {
    const placed = [...initiatives.flatMap((i) => [i.parent, ...(Array.isArray(i.solutions) ? i.solutions : [])]), ...list(data.left_out).map((l) => l.solution)].map(bare);
    uniq(others.flatMap((d) => list(d.solutions).map((s) => s.id))).forEach((id) => { if (!placed.includes(id)) out.push(`initiatives: ${id} is neither in an initiative nor in left_out`); });
  }
  return out;
}

const PHASES = ['prepare', 'build', 'pilot', 'decide', 'extend'];
const ends = (v) => (typeof v === 'number' ? [v, v] : range(v) ? [v.min, v.max] : null);
const cents = (a, b) => (b === null ? a === null : near(a, b, 0.06));

/** Applies again the rules and calculations of plans, KPIs, tests, measured value and improvement. */
export function checkDelivery(data, others = []) {
  const out = [];
  const plan = data.plan;
  if (isObject(plan)) {
    const steps = list(plan.steps); const at = new Map(steps.map((s) => [s.n, s])); const first = steps.find((s) => s.phase === 'pilot');
    if (steps.some((s, i) => s.n !== i + 1)) out.push('plan: the steps must be numbered from 1 without jumps');
    steps.forEach((s, i) => {
      oneOf(out, `step ${s.n}`, 'phase', s.phase, PHASES);
      if (i && PHASES.indexOf(steps[i - 1].phase) > PHASES.indexOf(s.phase)) out.push(`step ${s.n}: the phase ${s.phase} cannot go after ${steps[i - 1].phase}`);
      if (!s.role) out.push(`step ${s.n}: nobody is responsible`);
      if (!s.done_when) out.push(`step ${s.n}: it does not say when it is done`);
      (Array.isArray(s.needs) ? s.needs : []).forEach((n) => { if (!at.has(n) || n >= s.n) out.push(`step ${s.n}: it needs the step ${n}, which is not an earlier one`); });
      const touches = Array.isArray(s.touches) ? s.touches : [];
      touches.forEach((t) => oneOf(out, `step ${s.n}`, 'touches', t, ['systems', 'people', 'money', 'third_parties']));
      if (touches.length && !s.approval) out.push(`step ${s.n}: it touches ${touches.join(', ')} and nobody approves it`);
    });
    if (!first || !steps.some((s) => s.phase === 'decide' && s.n > first.n)) out.push('plan: it needs a pilot and, after it, a step to decide');
    list(plan.conditions).forEach((c) => { if (!at.has(c.step)) out.push(`condition ${c.from}: the step ${c.step} does not exist`); else if (first && c.step >= first.n) out.push(`condition ${c.from}: it must be met before the pilot (step ${first.n})`); });
    if (!isObject(plan.way_back) || !plan.way_back.how || !plan.way_back.role) out.push('plan: way_back needs how and role');
  }

  const kpis = list(data.kpis);
  kpis.forEach((k) => {
    oneOf(out, k.id, 'kind', k.kind, ['result', 'process', 'guardrail']); oneOf(out, k.id, 'better', k.better, ['lower', 'higher']);
    const base = isObject(k.baseline) ? k.baseline : {}; const target = isObject(k.target) ? k.target : {};
    if (!ends(base.value) && !base.how) out.push(`${k.id}: without a baseline, it must say how to measure it`);
    if (ends(base.value) && k.basis === 'hypothesis') out.push(`${k.id}: a baseline needs evidence, and its basis is not hypothesis`);
    oneOf(out, k.id, 'target.status', target.status, ['agreed', 'proposed', 'none']);
    if ((target.status === 'none') !== (ends(target.value) === null)) out.push(`${k.id}: target.status none goes with a target of null, and only then`);
  });
  uniq(kpis.map((k) => k.parent)).forEach((p) => {
    const own = kpis.filter((k) => k.parent === p);
    if (own.length < 2 || own.length > 5) out.push(`kpis of ${p}: there must be between two and five, not ${own.length}`);
    ['result', 'guardrail'].forEach((kind) => { if (!own.some((k) => k.kind === kind)) out.push(`kpis of ${p}: there is no ${kind}`); });
  });

  const tests = list(data.tests);
  tests.forEach((t) => {
    oneOf(out, `test ${t.n}`, 'severity', t.severity, ['blocking', 'minor']); oneOf(out, `test ${t.n}`, 'result', t.result, ['pass', 'fail', 'not_tested']);
    if (['pass', 'fail'].includes(t.result) && !(Array.isArray(t.evidence) && t.evidence.length)) out.push(`test ${t.n}: a ${t.result} needs evidence`);
  });
  if (new Set(tests.map((t) => t.n)).size !== tests.length) out.push('tests: a number is repeated');
  if (isObject(data.acceptance)) {
    const some = (severity, result) => tests.some((t) => t.severity === severity && t.result === result);
    const verdict = some('blocking', 'fail') ? 'reject' : some('blocking', 'not_tested') ? 'not_enough_evidence' : some('minor', 'fail') || some('minor', 'not_tested') ? 'accept_with_conditions' : 'accept';
    if (data.acceptance.verdict !== verdict) out.push(`acceptance: with these tests the verdict is ${verdict}, not ${data.acceptance.verdict}`);
    if (!data.acceptance.decides) out.push('acceptance: it does not say who decides');
    const before = others.filter((d) => d.acceptance === null && list(d.tests).length && list(d.tests)[0].solution === (tests[0] || {}).solution);
    if (before.length === 1) list(before[0].tests).forEach((b) => {
      const t = tests.find((x) => x.n === b.n);
      if (!t) out.push(`test ${b.n}: it was agreed before the pilot and is missing`);
      else if (t.severity !== b.severity || t.expected !== b.expected) out.push(`test ${b.n}: its severity or what was expected changed after the pilot; agreed: ${b.severity}, «${b.expected}»`);
    });
  }

  list(data.measured).forEach((m) => {
    const a = ends(m.before); const b = ends(m.after); const ok = m.comparable === 'yes' && a && b;
    oneOf(out, m.id, 'comparable', m.comparable, YES_NO); oneOf(out, m.id, 'better', m.better, ['lower', 'higher']);
    const single = ok && typeof m.before === 'number' && typeof m.after === 'number';
    const change = single ? m.after - m.before : null; const percent = single && m.before ? (change / m.before) * 100 : null;
    if (!cents(m.change, change)) out.push(`${m.id}: the change should be ${change === null ? null : +change.toFixed(2)}, not ${m.change}`);
    if (!cents(m.change_percent, percent)) out.push(`${m.id}: change_percent should be ${percent === null ? null : +percent.toFixed(1)}, not ${m.change_percent}`);
    const down = ok && b[1] < a[0]; const up = ok && b[0] > a[1];
    const result = !ok ? 'not_comparable' : !down && !up ? 'no_clear_change' : down === (m.better === 'lower') ? 'improved' : 'worse';
    if (m.result !== result) out.push(`${m.id}: the result is ${result}, not ${m.result}`);
    const goal = ends(m.target);
    const met = !goal ? 'no_target' : !b ? null : (m.better === 'lower' ? b[1] <= goal[1] : b[0] >= goal[0]) ? 'yes' : 'no';
    if (met && m.target_met !== met) out.push(`${m.id}: target_met is ${met}, not ${m.target_met}`);
  });
  list(data.value).forEach((v) => {
    const name = `value of ${v.initiative}`; const t = isObject(v.totals) ? v.totals : {}; const benefits = list(v.benefits); const costs = list(v.costs);
    benefits.forEach((b) => { oneOf(out, `${name}, ${b.what}`, 'kind', b.kind, ['cash', 'capacity', 'quality']); if (b.kind !== 'cash' && typeof b.amount_year === 'number') out.push(`${name}, ${b.what}: only a cash benefit has amount_year`); });
    costs.forEach((c) => oneOf(out, `${name}, ${c.what}`, 'when', c.when, ['once', 'yearly']));
    const cash = benefits.filter((b) => b.kind === 'cash'); const sum = (l, k) => l.reduce((n, x) => n + x[k], 0);
    const can = cash.length && v.costs_complete === 'yes' && cash.every((b) => typeof b.amount_year === 'number') && costs.every((c) => typeof c.amount === 'number');
    const keys = ['benefit_year', 'cost_once', 'cost_year', 'net_first_year', 'roi_percent', 'payback_months', 'tco_3_years'];
    if (!can) {
      if (t.status !== 'not_calculable' || keys.some((k) => t[k] !== null)) out.push(`${name}: without a cash benefit and complete costs, totals is not_calculable and every figure null`);
      else if (!t.why_not) out.push(`${name}: it does not say why the return cannot be calculated`);
      return;
    }
    const year = sum(cash, 'amount_year'); const once = sum(costs.filter((c) => c.when === 'once'), 'amount'); const yearly = sum(costs.filter((c) => c.when === 'yearly'), 'amount');
    const net = year - yearly - once;
    const right = { benefit_year: year, cost_once: once, cost_year: yearly, net_first_year: net, roi_percent: once + yearly ? (net / (once + yearly)) * 100 : null, payback_months: year > yearly ? once / ((year - yearly) / 12) : null, tco_3_years: once + 3 * yearly };
    if (t.status !== 'calculated') out.push(`${name}: totals.status is calculated`);
    keys.forEach((k) => { if (!cents(t[k], right[k])) out.push(`${name}: ${k} should be ${right[k] === null ? null : +right[k].toFixed(1)}, not ${t[k]}`); });
  });

  list(data.decisions).forEach((d) => {
    const name = `decision on ${d.initiative}`; oneOf(out, name, 'decision', d.decision, ['stop', 'adjust', 'measure_more', 'extend', 'keep']);
    if (!d.decides) out.push(`${name}: it does not say who decides`);
    if (!isObject(d.next_step) || !d.next_step.what || !d.next_step.role) out.push(`${name}: next_step needs what and role`);
    const verdicts = others.filter((o) => isObject(o.acceptance) && list(o.decisions).length === 0 && list(data.decisions).length === 1).map((o) => o.acceptance.verdict);
    if (verdicts.length === 1 && verdicts[0] === 'reject' && d.decision !== 'stop') out.push(`${name}: its solution was rejected, so the decision is stop, not ${d.decision}`);
  });
  list(data.signals).forEach((s) => {
    oneOf(out, s.id, 'kind', s.kind, ['side_effect', 'new_problem', 'idea', 'drift']); oneOf(out, s.id, 'goes_to', s.goes_to, ['WF-03', 'WF-04', 'WF-05', 'WF-09', 'none']);
  });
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
  const results = []; const clients = new Set(); const found = []; const ids = new Map(); const prior = new Map();
  const learn = (data) => {
    if (!ids.has(data.client_id)) { ids.set(data.client_id, new Set()); prior.set(data.client_id, []); }
    idsIn(data.data).forEach((id) => ids.get(data.client_id).add(id));
    if (isObject(data.data)) prior.get(data.client_id).push(data.data);
  };
  paths.flatMap(jsonFiles).forEach((file) => {
    let data; try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { results.push({ file, problems: ['Invalid JSON: ' + e.message] }); return; }
    if (!isObject(data) || !('contract' in data)) return; // run.json and other files of the platform
    clients.add(data.client_id);
    const r = { file, status: data.status, problems: [] };
    results.push(r); found.push([r, data]); learn(data);
  });
  known.flatMap(jsonFiles).forEach((file) => {
    let data; try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; } // a cut or foreign file only gives no ids
    if (!isObject(data) || !('contract' in data)) return;
    clients.add(data.client_id); learn(data);
  });
  // A process map points to a department that the department map defines: check after reading them all
  found.forEach(([r, data]) => { r.problems = checkEnvelope(data, ids.get(data.client_id), prior.get(data.client_id).filter((d) => d !== data.data)); });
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
