// AI-COS project: node --test tests/aicos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { checkDelivery, checkDesign, checkEnvelope, checkFigures, checkFiles, checkFlow } from '../projects/ai-consulting-os/scripts/validate-contract.mjs';
import { finalReport, isEnglish, readDeliverables } from '../projects/ai-consulting-os/scripts/final-report.mjs';
import { toBpmn } from '../projects/ai-consulting-os/skills/bpmn-generation/scripts/to-bpmn.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../projects/ai-consulting-os');
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8');
const ids = (folder, ext) => fs.readdirSync(path.join(DIR, folder)).map((f) => f.replace(ext, '')).sort();
const envelope = () => JSON.parse(read('knowledge/aicos-contract.md').match(/```json\n([\s\S]*?)\n```/)[1]);
const flow = () => ({ process: 'PRO-01', name: 'Invoices & <more>', lanes: [{ id: 'L1', name: 'Accountant' }, { id: 'L2', name: 'CFO' }],
  nodes: [{ id: 'a', type: 'start', name: 'Received', lane: 'L1' }, { id: 'b', type: 'exclusive', name: 'Over 3,000?', lane: 'L1' }, { id: 'c', type: 'task', name: 'Approve', lane: 'L2' }, { id: 'd', type: 'task', name: 'Pay', lane: 'L1' }, { id: 'e', type: 'end', name: 'Paid', lane: 'L1' }],
  edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c', label: 'yes' }, { from: 'b', to: 'd', label: 'no' }, { from: 'c', to: 'd' }, { from: 'd', to: 'e' }] });

test('the example of the contract follows the contract', () => assert.deepEqual(checkEnvelope(envelope()), []));
test('the validator finds untraceable facts, unknown references and wrong states', () => {
  const e = envelope();
  e.data = { units: [{ id: 'ROLE-01', parent: 'DEP-09', basis: 'fact', evidence: [] }, { id: 'ROLE-02', parent: null, basis: 'fact', evidence: ['EV-77'] }, { id: 'ROLE-03', basis: 'reported', evidence: [] }] };
  e.evidence[0].source = 'SRC-09';
  const found = checkEnvelope(e).join('\n');
  [/ROLE-01: a fact without evidence/, /ROLE-03: a reported statement without evidence/, /parent DEP-09/, /EV-77 does not exist/, /SRC-09 is not in sources/].forEach((re) => assert.match(found, re));
  assert.match(checkEnvelope({ ...envelope(), status: 'done' }).join(), /status/);
  assert.match(checkEnvelope({ ...envelope(), status: 'blocked', missing: [] }).join(), /blocked/);
});
test('files of two clients together are reported', () => {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || '/tmp'), 'aicos-'));
  try {
    fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify(envelope()));
    fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ ...envelope(), client_id: 'other' }));
    fs.writeFileSync(path.join(dir, 'run.json'), '{}');
    assert.match(JSON.stringify(checkFiles([dir])), /Several clients mixed/);
  } finally { fs.rmSync(dir, { recursive: true }); }
});
test('flows: dead ends and unlabelled decisions are reported, loops are allowed', () => {
  assert.deepEqual(checkFlow(flow()), []);
  const loop = flow(); loop.edges.push({ from: 'c', to: 'a' });
  assert.deepEqual(checkFlow(loop), []);
  const bad = flow(); bad.edges[1].label = null; bad.edges.pop();
  assert.match(checkFlow(bad).join(), /two labelled/); assert.match(checkFlow(bad).join(), /never reaches an end/);
});
test('BPMN: every element has its shape, references exist and texts are escaped', () => {
  const f = flow(); f.edges.push({ from: 'c', to: 'b', label: 'back' });
  const xml = toBpmn(f);
  assert.match(xml, /Invoices &amp; &lt;more&gt;/);
  const all = (re) => [...xml.matchAll(re)].map((m) => m[1]);
  const defined = new Set(all(/ id="([^"]+)"/g));
  assert.equal(defined.size, all(/ id="([^"]+)"/g).length);
  [...all(/(?:sourceRef|targetRef|bpmnElement|processRef)="([^"]+)"/g), ...all(/<bpmn:(?:incoming|outgoing|flowNodeRef)>([^<]+)</g)].forEach((r) => assert.ok(defined.has(r), r));
  assert.equal(all(/<bpmndi:BPMNShape id="(Node[^"]+)"/g).length, 5);
  assert.equal(all(/<bpmndi:BPMNEdge id="([^"]+)"/g).length, 6);
  assert.doesNotMatch(xml, /NaN|undefined/);
  assert.throws(() => toBpmn({ ...f, edges: [{ from: 'a', to: 'zz' }] }), /not correct/);
});
test('the catalog says what exists, and every skill has cases with a holdout one', () => {
  const catalog = read('knowledge/aicos-catalog.md');
  const available = [...catalog.matchAll(/^\| `([^`]+)` .*\| Available \|$/gm)].map((m) => m[1]).sort();
  assert.deepEqual(available, [...ids('agents', '.agent.md'), ...ids('workflows', '.workflow.json')].sort());
  const skills = ids('skills', '');
  assert.deepEqual([...catalog.matchAll(/^\| \d \| (.*) \| Available \|$/gm)].flatMap((m) => m[1].split(', ')).sort(), skills);
  skills.forEach((s) => {
    const { cases } = JSON.parse(read(`skills/${s}/evals/evals.json`));
    assert.ok(cases.length >= 3 && cases.some((c) => c.holdout), s);
    cases.flatMap((c) => c.checks).filter((c) => /regex/.test(c.type)).forEach((c) => new RegExp(c.value));
    ['**Input**', '**Output**', '## Method', '## Checks', '## Example', '## Limitations'].forEach((t) => assert.ok(read(`skills/${s}/SKILL.md`).includes(t), `${s}: ${t}`));
  });
});

test('a parent may come from another file of the same client, never from another client', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aicos-parent-'));
  const env = (client_id, data) => ({ contract: 'aicos/1.0', client_id, workflow: 'wf', step: 's', agent: 'a', status: 'complete', summary: 'x', data, sources: [], evidence: [], assumptions: [], missing: [], confidence: { level: 'low', reason: 'x' }, recommendations: [], risks: [], next_actions: [], review: { required: true }, limitations: [] });
  const save = (n, e) => { const f = path.join(dir, n); fs.writeFileSync(f, JSON.stringify(e)); return f; };
  const process = { processes: [{ id: 'PRO-01', parent: 'DEP-01', basis: 'hypothesis', evidence: [] }] };
  const a = save('process.json', env('one', process));
  const dep = { departments: [{ id: 'DEP-01', parent: null, basis: 'hypothesis', evidence: [] }] };
  const bad = (files) => checkFiles(files).filter((r) => r.problems.some((p) => /parent DEP-01/.test(p))).length;
  assert.equal(bad([a]), 1);
  assert.equal(bad([a, save('department.json', env('one', dep))]), 0);
  assert.equal(bad([a, save('other.json', env('two', dep))]), 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the engine understands both answers of the quality gate, and only "ready" skips the correction', async () => {
  const C = createRequire(import.meta.url)('../assets/js/core.js');
  for (const id of ['wf-01-client-onboarding', 'wf-02-department-discovery', 'wf-03-process-mapping', 'wf-04-ai-opportunity-assessment', 'wf-05-solution-design', 'wf-06-transformation-roadmap', 'wf-07-implementation-planning', 'wf-08-solution-evaluation', 'wf-09-value-measurement', 'wf-10-continuous-improvement']) {
    const edges = JSON.parse(read(`workflows/${id}.workflow.json`)).edges.filter((e) => e.from === 'gate');
    for (const [answer, corrects] of [['correct first\n\n- PRO-02: …', true], ['**correct first**\n\nTwo fixes', true], ['ready\n\nOnly small points', false], ['`ready`', false]]) {
      const wf = { id: 'mini', type: 'workflow', name: 'Mini', inputs: [], nodes: [{ id: 'start', type: 'start', title: 'Start' }, { id: 'gate', type: 'condition', title: 'Gate', instructions: 'Check' }, ...edges.map((e) => ({ id: e.to, type: 'end', title: e.to }))],
        edges: [{ id: 's', from: 'start', to: 'gate' }, ...edges] };
      const run = await C.runWorkflow({ config: {}, items: [wf] }, wf, {}, { llm: async () => answer });
      assert.equal(run.steps.some((s) => s.nodeId === 'correct'), corrects, `${id}: ${answer}`);
    }
  }
});

test('the validator repeats the calculations of time, capacity and priority', () => {
  const r = (min, max) => ({ min, max });
  const time = (hours) => [{ task: 'TSK-01', volume: { value: 300 }, minutes_per_case: r(4, 6), hours_per_period: hours, source_kind: 'measured' }];
  assert.deepEqual(checkFigures({ time: time(r(20, 30)) }), []);
  assert.match(checkFigures({ time: time(r(20, 45)) }).join(), /max hours should be 30, not 45/);
  assert.deepEqual(checkFigures({ time: [{ task: 'TSK-02', volume: null, minutes_per_case: null, hours_per_period: null, source_kind: 'unknown' }] }), []);
  const load = (l) => [{ role: 'Accountant', hours_needed: r(54, 80), hours_available: r(120, 120), load_percent: l }];
  assert.deepEqual(checkFigures({ capacity: load(r(45, 67)) }), []);
  assert.match(checkFigures({ capacity: load(r(45, 80)) }).join(), /max load should be 67%/);
  const opp = (id, levels, score, decision, rank) => ({ id, type: 'automation', addresses: ['OBJ-01'], priority: { ...Object.fromEntries(['value', 'feasibility', 'confidence', 'risk'].map((k, i) => [k, { level: levels[i] }])), score, decision, rank } });
  assert.deepEqual(checkFigures({ opportunities: [opp('OPP-01', [3, 3, 2, 2], 18, 'candidate', 1), opp('OPP-02', [2, 2, 2, 1], 8, 'candidate', 2), opp('OPP-03', [3, 2, 1, 1], 6, 'measure_first', 3), opp('OPP-04', [3, 3, 3, 3], 27, 'review_risk_first', 4)] }), []);
  const bad = checkFigures({ opportunities: [opp('OPP-01', [3, 3, 3, 3], 27, 'candidate', 1), { ...opp('OPP-02', [2, 2, 2, 1], 9, 'candidate', 2), type: 'ai', addresses: [] }] }).join('\n');
  [/OPP-01: with these levels the decision is review_risk_first/, /OPP-02: the score should be 8, not 9/, /OPP-02: it is not linked/, /OPP-02: type ai without/, /OPP-02 should be ranked before OPP-01/].forEach((x) => assert.match(bad, x));
});

test('the validator can check one step, with earlier results only as known ids', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aicos-step-'));
  const env = (step, data, client_id = 'one') => JSON.stringify({ contract: 'aicos/1.0', client_id, workflow: 'wf', step, agent: 'a', status: 'complete', summary: 'x', data, sources: [], evidence: [], assumptions: [], missing: [], confidence: { level: 'low', reason: 'x' }, recommendations: [], risks: [], next_actions: [], review: { required: true }, limitations: [] });
  ['files', 'inputs'].forEach((d) => fs.mkdirSync(path.join(dir, d)));
  const put = (f, t) => fs.writeFileSync(path.join(dir, f), t);
  put('inputs/map.json', env('map', { tasks: [{ id: 'TSK-01', basis: 'wrong' }] }));
  put('files/good.json', env('good', { opportunities: [{ id: 'OPP-01', parent: 'TSK-01', addresses: ['OBJ-01'] }] }));
  put('files/bad.json', env('bad', { time: [{ task: 'TSK-01', source_kind: 'unknown', basis: null }] }));
  const files = [path.join(dir, 'files')]; const known = [path.join(dir, 'inputs')];
  const problems = (o) => checkFiles(files, o).flatMap((r) => r.problems).join('\n');
  assert.equal(problems({ known, step: 'good' }), '');
  assert.match(problems({ step: 'good' }), /parent TSK-01/);
  assert.match(problems({ known, step: 'bad' }), /time of TSK-01: basis/);
  assert.match(problems({ known, step: 'none' }), /No envelope/);
  put('inputs/other.json', env('map', {}, 'two'));
  assert.match(problems({ known, step: 'good' }), /Several clients mixed/);
  put('inputs/other.json', '{"cut": '); put('files/broken.json', '{');
  assert.match(problems({ known, step: 'good' }), /^Invalid JSON[^\n]*$/);
  fs.rmSync(dir, { recursive: true, force: true });
});

/* The engine with the real commands of WF-04 and a scripted AI */
test('WF-04 repairs a wrong file once, and a file still wrong reaches the review instead of looping', async () => {
  const C = createRequire(import.meta.url)('../assets/js/core.js');
  const wf = JSON.parse(read('workflows/wf-04-ai-opportunity-assessment.workflow.json')); wf.id = 'wf-04-ai-opportunity-assessment'; wf.type = 'workflow';
  const nodes = wf.nodes.map((n) => ({ ...n, agent: undefined, skills: undefined }));
  const go = async (repairs) => {
    const llm = async (composed, { node }) => {
      if (node.id === 'gate') return 'ready';
      if (node.id === 'end') return 'brief';
      const good = node.id !== 'productivity' && (node.id !== 'fix_productivity' || repairs);
      const step = { productivity: 'productivity', fix_productivity: 'productivity', discover: 'discover' }[node.id] || 'prioritize';
      if (node.id === 'fix_productivity') assert.match(composed.user, /source_kind must be/);
      const e = { contract: 'aicos/1.0', client_id: 'one', workflow: wf.id, step, agent: 'a', status: 'complete', summary: 'x', data: step === 'productivity' ? { time: [{ task: 'TSK-01', source_kind: good ? 'unknown' : null, basis: 'hypothesis', evidence: [] }] } : {}, sources: [], evidence: [], assumptions: [], missing: [], confidence: { level: 'low', reason: 'x' }, recommendations: [], risks: [], next_actions: [], review: { required: true }, limitations: [] };
      return '````json file=' + node.files[0].replace('{{client_id}}', 'one').replace('{{department_id}}', 'dep') + '\n' + JSON.stringify(e) + '\n````';
    };
    const exec = async ({ command, run }) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aicos-wf4-'));
      C.runFiles(run).forEach((f) => { const t = path.join(dir, 'files', f.path); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, f.content); });
      const step = (command.match(/--step (\w+)/) || [])[1];
      const bad = checkFiles([path.join(dir, 'files')], { step }).flatMap((r) => r.problems);
      fs.rmSync(dir, { recursive: true, force: true });
      return { code: bad.length ? 1 : 0, output: bad.join('\n') };
    };
    return C.runWorkflow({ config: {}, items: [] }, { ...wf, nodes }, { client_id: 'one', department_id: 'dep' }, { llm, exec, human: async () => ({ approved: true, notes: '' }) });
  };
  for (const [repairs, last] of [[true, 'pass'], [false, 'fail']]) {
    const run = await go(repairs); const ids = run.steps.map((s) => s.nodeId);
    assert.equal(run.status, 'completed', run.error);
    assert.equal(ids.filter((i) => i === 'fix_productivity').length, 1);
    assert.equal(ids.includes('fix_opportunities'), false);
    assert.equal(run.steps.find((s) => s.nodeId === 'check_all').decision, last);
    assert.equal(ids.filter((i) => i === 'approval').length, 1);
  }
});

test('the validator applies the rules of solutions, changes, risks and initiatives', () => {
  const ok = (data, others) => assert.deepEqual(checkDesign(data, others), []);
  const bad = (data, re, others) => assert.match(checkDesign(data, others).join('\n'), re);
  const sol = (x = {}) => ({ id: 'SOL-01', options: [{ name: 'a', kind: 'no_new_technology', chosen: false }, { name: 'b', kind: 'automation', chosen: true }], parts: [{ name: 'p', kind: 'rule', exists: 'no' }], data: [{ what: 'd', personal: 'no', exists: 'yes' }], human_control: [], ai: null, readiness: 'ready_for_pilot', ...x });
  ok({ solutions: [sol()] });
  bad({ solutions: [sol({ options: [{ name: 'b', kind: 'automation', chosen: true }] })] }, /at least two options/);
  bad({ solutions: [sol({ data: [{ what: 'd', personal: 'no', exists: 'unknown' }] })] }, /readiness is confirm_first/);
  bad({ solutions: [sol({ ai: { autonomy: 0 } })] }, /part of kind ai needs[^]*no person decides/);

  const map = { processes: [{ id: 'PRO-02' }], tasks: [{ id: 'TSK-01' }, { id: 'TSK-02' }] }; const flow = { process: 'PRO-02' };
  ok({ flow, changes: [{ task: 'TSK-01', change: 'kept' }, { task: 'TSK-02', change: 'moved', solution: 'SOL-01' }, { task: 'Fill in', change: 'new', solution: 'SOL-01' }] }, [map]);
  bad({ flow, changes: [{ task: 'TSK-01', change: 'removed' }] }, /which solution causes it[^]*TSK-02 of the process map/, [map]);

  const risk = (likelihood, impact, level, decision, control) => ({ id: 'RSK-501', parent: 'SOL-01', category: 'money', likelihood, impact, level, decision, control });
  const verdict = (v, review = []) => [{ solution: 'SOL-01', verdict: v, specialist_review: review }]; const c = (when) => ({ role: 'Accountant', when });
  ok({ risk_register: [risk(2, 2, 4, 'control_during_pilot', c('during_pilot'))], verdicts: verdict('can_start') });
  ok({ risk_register: [risk(2, 3, 6, 'control_before_pilot', c('before_pilot'))], verdicts: verdict('start_with_conditions') });
  ok({ risk_register: [], verdicts: verdict('start_with_conditions', ['DPO: …']) });
  bad({ risk_register: [risk(3, 3, 9, 'control_before_pilot', null)], verdicts: verdict('start_with_conditions') }, /decision is stop/);
  bad({ risk_register: [risk(3, 3, 9, 'stop', null)], verdicts: verdict('start_with_conditions') }, /it is do_not_start/);
  bad({ risk_register: [risk(2, 3, 5, 'control_before_pilot', c('during_pilot'))], verdicts: [] }, /level should be 6[^]*before_pilot[^]*SOL-01 needs one verdict/);
  bad({ risk_register: [], verdicts: verdict('can_start') }, /SOL-02 needs one verdict/, [{ solutions: [{ id: 'SOL-01' }, { id: 'SOL-02' }] }]);

  const ini = (n, wave, order, depends_on = [], x = {}) => ({ id: 'INI-0' + n, parent: 'pro-02/SOL-0' + n, wave, order, depends_on, count: { new_parts: 1, systems: 1, roles: 1 }, size: 'small', ...x });
  const waves = [{ wave: 1, initiatives: ['INI-02'] }, { wave: 2, initiatives: ['INI-01'] }]; const made = (id) => ({ id, parts: [{ kind: 'system', exists: 'yes' }, { kind: 'form', exists: 'no' }] }); const designs = [{ solutions: ['SOL-01', 'SOL-02', 'SOL-03'].map(made) }];
  ok({ initiatives: [ini(1, 2, 2, ['INI-02']), ini(2, 1, 1)], waves, left_out: [{ solution: 'SOL-03' }] }, designs);
  bad({ initiatives: [ini(1, 1, 1, ['INI-02']), ini(2, 1, 1)], waves }, /later wave than INI-02[^]*without repeating[^]*wave 1: its initiatives are INI-01, INI-02/);
  const counted = [{ solutions: [{ id: 'SOL-02', parts: [{ kind: 'system', exists: 'unknown' }, { kind: 'rule', exists: 'unknown' }, { kind: 'role', exists: 'yes' }] }] }];
  ok({ initiatives: [ini(2, 1, 1)], waves: waves.slice(0, 1) }, counted);
  bad({ initiatives: [ini(2, 1, 1, [], { count: { new_parts: 0, systems: 1, roles: 1 } })], waves: waves.slice(0, 1) }, /1 new or unknown parts and 1 systems, not 0 and 1/, counted);
  bad({ initiatives: [ini(2, 1, 1, [], { count: { new_parts: 2, systems: 2, roles: 3 } })], waves: waves.slice(0, 1) }, /size is large[^]*SOL-01 is neither/, designs);
});

test('the validator applies the rules of plans, KPIs, tests, value and improvement', () => {
  const ok = (data, others) => assert.deepEqual(checkDelivery(data, others), []);
  const bad = (data, re, others) => assert.match(checkDelivery(data, others).join('\n'), re);

  const s = (n, phase, x = {}) => ({ n, phase, role: 'Accountant', needs: n > 1 ? [n - 1] : [], touches: [], approval: null, done_when: '…', ...x });
  const plan = (steps, conditions = []) => ({ plan: { steps, conditions, way_back: { how: '…', role: 'Head of finance' } } });
  ok(plan([s(1, 'prepare'), s(2, 'pilot', { touches: ['people'], approval: 'Head of finance' }), s(3, 'decide')], [{ from: 'GAP-01', step: 1 }]));
  bad(plan([s(1, 'prepare'), s(2, 'pilot', { touches: ['systems'] })], [{ from: 'GAP-01', step: 2 }]), /nobody approves it[^]*a step to decide[^]*before the pilot \(step 2\)/);
  bad(plan([s(1, 'pilot', { needs: [2] }), s(2, 'prepare'), s(3, 'decide')]), /needs the step 2[^]*prepare cannot go after pilot/);

  const k = (id, kind, x = {}) => ({ id, kind, parent: 'INI-01', better: 'lower', baseline: { value: 3 }, target: { value: null, status: 'none' }, basis: 'fact', ...x });
  ok({ kpis: [k('KPI-01', 'result'), k('KPI-02', 'guardrail', { baseline: { value: null, how: '…' }, basis: 'hypothesis', target: { value: 1, status: 'proposed' } })] });
  bad({ kpis: [k('KPI-01', 'result', { baseline: { value: null }, target: { value: 5, status: 'none' } })] }, /how to measure it[^]*target of null[^]*between two and five[^]*no guardrail/);

  const t = (n, severity, result, x = {}) => ({ n, solution: 'SOL-01', severity, result, expected: 'None', evidence: result === 'not_tested' ? [] : ['EV-801'], ...x });
  const a = (verdict) => ({ verdict, decides: 'Head of finance' });
  ok({ tests: [t(1, 'blocking', 'pass'), t(2, 'minor', 'fail')], acceptance: a('accept_with_conditions') });
  ok({ tests: [t(1, 'blocking', 'not_tested')], acceptance: null });
  bad({ tests: [t(1, 'blocking', 'fail'), t(2, 'blocking', 'not_tested')], acceptance: a('not_enough_evidence') }, /verdict is reject/);
  bad({ tests: [t(1, 'minor', 'pass', { evidence: [] })], acceptance: a('accept') }, /needs evidence[^]*severity or what was expected changed[^]*test 2: it was agreed/, [{ tests: [t(1, 'blocking', 'not_tested'), t(2, 'minor', 'not_tested')], acceptance: null }]);

  const m = (x) => ({ id: 'MV-01', better: 'lower', before: 30, after: 12, comparable: 'yes', change: -18, change_percent: -60, result: 'improved', target: 10, target_met: 'no', ...x });
  ok({ measured: [m({}), m({ before: { min: 2, max: 3 }, after: 1, change: null, change_percent: null, target: null, target_met: 'no_target' }), m({ before: { min: 4, max: 6 }, after: { min: 4, max: 5 }, change: null, change_percent: null, result: 'no_clear_change', target_met: 'yes' })] });
  bad({ measured: [m({ change_percent: -18, result: 'worse', target_met: 'yes' })] }, /should be -60[^]*result is improved[^]*target_met is no/);
  bad({ measured: [m({ comparable: 'no' })] }, /change should be null[^]*not_comparable/);

  const none = { status: 'not_calculable', why_not: '…', benefit_year: null, cost_once: null, cost_year: null, net_first_year: null, roi_percent: null, payback_months: null, tco_3_years: null };
  const v = (x) => ({ value: [{ initiative: 'INI-01', benefits: [{ what: 'overtime', kind: 'cash', amount_year: 3600 }], costs: [{ what: 'tool', when: 'once', amount: 1000 }, { what: 'licence', when: 'yearly', amount: 600 }], costs_complete: 'yes', totals: { status: 'calculated', benefit_year: 3600, cost_once: 1000, cost_year: 600, net_first_year: 2000, roi_percent: 125, payback_months: 4, tco_3_years: 2800 }, ...x }] });
  ok(v({})); ok(v({ costs_complete: 'unknown', totals: none }));
  ok(v({ benefits: [{ what: 'hours', kind: 'capacity', amount_year: null }], totals: none }));
  bad(v({ costs_complete: 'unknown' }), /not_calculable/);
  bad(v({ benefits: [{ what: 'hours', kind: 'capacity', amount_year: 3600 }], totals: none }), /only a cash benefit/);
  bad(v({ totals: { ...v({}).value[0].totals, roi_percent: 225 } }), /roi_percent should be 125/);

  const d = (decision) => ({ decisions: [{ initiative: 'INI-01', decision, decides: 'CFO', next_step: { what: '…', role: '…' } }], signals: [{ id: 'PRB-1001', kind: 'idea', goes_to: 'WF-04' }] });
  ok(d('keep')); bad(d('extend'), /decision is stop/, [{ tests: [], acceptance: a('reject') }]);
});

test('the final report gathers the deliverables without hiding bad results', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aicos-report-'));
  const put = (file, workflow, data, x = {}) => { const f = path.join(dir, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ contract: 'aicos/1.0', client_id: 'demo', workflow, status: 'partial', summary: '', missing: [], sources: [], ...x, data })); };
  const q = (question) => [{ id: 'GAP-01', question, ask: 'Head of finance', blocking: true }];
  const check = (n, result, observed) => ({ n, question: 'Question ' + n, severity: 'blocking', expected: '0', observed, result });
  try {
    put('onboarding/client-profile.json', 'wf-01-client-onboarding', { objectives: [{ id: 'OBJ-01', text: '<script>alert(1)</script>', baseline: null, target: '4', owner: 'CFO', basis: 'fact' }] }, { missing: q('How many invoices arrive each month?') });
    put('roadmap/roadmap.json', 'wf-06-transformation-roadmap', { initiatives: [{ id: 'INI-01', name: 'Matching rule', wave: 1, order: 1 }, { id: 'INI-02', name: 'Form', wave: 2, order: 2 }], waves: [] }, { missing: q('How many invoices arrive in each month?') });
    put('initiatives/ini-01/acceptance-tests.json', 'wf-07-implementation-planning', { tests: [check(1, 'not_tested', null)], acceptance: null }, { missing: q('Who signs the payment of suppliers?') });
    put('initiatives/ini-01/evaluation.json', 'wf-08-solution-evaluation', { tests: [check(1, 'fail', '3 of 204'), check(2, 'fail', 'late')], acceptance: { verdict: 'reject', reason: 'Test 1', conditions: [] } });
    put('initiatives/ini-01/value-2027-q1.json', 'wf-09-value-measurement', { measured: [{ id: 'MV-01', name: 'Wrong matches', unit: '%', before: null, after: 1.5, result: 'not_comparable', target: 0, target_met: 'no', other_causes: [] }], value: [{ benefits: [], costs: [], costs_complete: 'no', totals: { status: 'not_calculable', why_not: 'No cash benefit' } }] });
    const en = finalReport(readDeliverables(dir)); const part = (id, html = en) => html.split(`<section id="${id}">`)[1].split('</section>')[0];
    assert.ok(!en.includes('<script>')); assert.match(en, /&lt;script&gt;/);
    assert.match(part('glance'), /reject<[^]*not comparable<[^]*target not met<[^]*INI-02[^]*Not evaluated[^]*WF-10<\/td>[^]*Not done yet/);
    assert.equal(part('initiatives').split('Added after the pilot').length, 2);
    assert.match(part('initiatives'), /<b>2<\/b> Question 2<br><em>Added after the pilot/);
    assert.match(part('initiatives'), /not calculable<\/span> No cash benefit/);
    assert.equal(part('annex').split('<b>GAP-01</b>').length, 3, 'the repeated question once, the different one apart');
    assert.ok(!/undefined|\[object|NaN/.test(en));
    const broken = finalReport(readDeliverables(dir), { problems: { 'roadmap/roadmap.json': ['no summary'] } });
    assert.match(part('glance', broken), /WF-06<\/td>[^]*with errors of form/); assert.match(part('annex', broken), /no summary/);
    assert.ok(isEnglish({ summary: 'The pilot is not accepted: three invoices were matched to the wrong order.' }));
    assert.ok(!isEnglish({ summary: 'El piloto no se acepta: tres facturas se emparejaron con un pedido que no era el suyo.', missing: q('¿Quién firma los pagos?') }));
    put('other.json', 'wf-01-client-onboarding', {}, { client_id: 'other' });
    assert.throws(() => readDeliverables(dir), /mixes clients/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
