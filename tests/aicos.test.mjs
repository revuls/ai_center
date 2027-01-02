// AI-COS project: node --test tests/aicos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { checkEnvelope, checkFiles, checkFlow } from '../projects/ai-consulting-os/scripts/validate-contract.mjs';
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
  assert.deepEqual(catalog.match(/^\| 1 \| (.*) \| Available \|$/m)[1].split(', ').sort(), skills);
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
  for (const id of ['wf-01-client-onboarding', 'wf-02-department-discovery', 'wf-03-process-mapping']) {
    const edges = JSON.parse(read(`workflows/${id}.workflow.json`)).edges.filter((e) => e.from === 'gate');
    for (const [answer, corrects] of [['correct first\n\n- PRO-02: …', true], ['**correct first**\n\nTwo fixes', true], ['ready\n\nOnly small points', false], ['`ready`', false]]) {
      const wf = { id: 'mini', type: 'workflow', name: 'Mini', inputs: [], nodes: [{ id: 'start', type: 'start', title: 'Start' }, { id: 'gate', type: 'condition', title: 'Gate', instructions: 'Check' }, ...edges.map((e) => ({ id: e.to, type: 'end', title: e.to }))],
        edges: [{ id: 's', from: 'start', to: 'gate' }, ...edges] };
      const run = await C.runWorkflow({ config: {}, items: [wf] }, wf, {}, { llm: async () => answer });
      assert.equal(run.steps.some((s) => s.nodeId === 'correct'), corrects, `${id}: ${answer}`);
    }
  }
});
