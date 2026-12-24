import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../assets/js/core.js');

const makeLib = (items = [], config = {}) => ({ config, items });
const loopWorkflow = () => ({
  id: 'loop', type: 'workflow', name: 'Loop', inputs: [], hooks: [],
  nodes: [
    { id: 'start', type: 'start', title: 'Start' },
    { id: 'fix', type: 'step', title: 'Fix', instructions: 'Fix it' },
    { id: 'tests', type: 'check', title: 'Tests', command: 'run-tests' },
    { id: 'end', type: 'end', title: 'End' }
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'fix' }, { id: 'e2', from: 'fix', to: 'tests' },
    { id: 'e3', from: 'tests', to: 'fix', label: 'fail' }, { id: 'e4', from: 'tests', to: 'end', label: 'pass' }
  ]
});

test('a loop that never succeeds ends in error, not completed', async () => {
  const run = await C.runWorkflow(makeLib(), loopWorkflow(), {}, { llm: async () => 'try', exec: async () => ({ code: 1, output: 'boom' }) });
  assert.equal(run.status, 'error');
  assert.match(run.error, /«Fix».*5 iterations/);
  assert.equal(run.steps.some((s) => s.type === 'end'), false);
});

test('a loop that succeeds on its last allowed iteration completes', async () => {
  let n = 0;
  const run = await C.runWorkflow(makeLib(), loopWorkflow(), {}, { llm: async () => 'try', exec: async () => ({ code: ++n < 5 ? 1 : 0, output: '' }) });
  assert.equal(run.status, 'completed');
});

test('a review nobody can answer leaves the run pending and runs nothing after it', async () => {
  const wf = loopWorkflow();
  wf.nodes[2] = { id: 'tests', type: 'human', title: 'Approve' };
  const run = await C.runWorkflow(makeLib(), wf, {}, { llm: async () => 'x', human: async () => { throw C.pendingReviewError('No terminal'); } });
  assert.equal(run.status, 'pending-review');
  assert.equal(run.steps.at(-1).status, 'pending');
  assert.equal(run.steps.some((s) => s.type === 'end'), false);
});

test('composeStep lists preferred models as step > prompt > agent', () => {
  const lib = makeLib([
    { type: 'agent', id: 'a', name: 'A', description: '', body: '', model: 'Claude Opus 5.5', skills: [], knowledge: [], mcp: [] },
    { type: 'prompt', id: 'p', name: 'P', description: '', body: 'Do', model: 'Claude Sonnet 5.5' }
  ]);
  const wf = loopWorkflow();
  Object.assign(wf.nodes[1], { agent: 'a', prompt: 'p', model: 'haiku' });
  const composed = C.composeStep(lib, wf, wf.nodes[1], {});
  assert.deepEqual(composed.modelPrefs.map((m) => m.source), ['step', 'prompt', 'agent']);
  assert.equal(composed.model, 'haiku');
});

const pick = (value, provider, opts = {}) => C.resolveModel([{ source: opts.source || 'agent', value }], provider, Object.assign({ general: 'GENERAL' }, opts)).model;

test('resolveModel turns display names into ids for Claude engines', () => {
  assert.equal(pick('Claude Opus 5.5', 'claude-cli'), 'claude-opus-5-5');
  assert.equal(pick('Claude Sonnet 5.5', 'claude-code'), 'claude-sonnet-5-5');
  assert.equal(pick('Claude Sonnet 5.5', 'anthropic'), 'claude-sonnet-5-5');
  assert.equal(pick('Claude Opus', 'claude-cli'), 'opus');
  assert.equal(pick('opus[1m]', 'claude-cli'), 'opus[1m]');
  assert.equal(pick('GPT-5 / Claude Sonnet 5.5', 'claude-cli'), 'claude-sonnet-5-5');
});

test('resolveModel falls back to the general model when the engine cannot run the preferred one', () => {
  assert.equal(pick('Claude Opus 5.5', 'codex-cli'), 'GENERAL');
  assert.equal(pick('GPT-5', 'claude-cli'), 'GENERAL');
  assert.equal(pick('opus', 'anthropic', { source: 'step' }), 'GENERAL');
  assert.equal(pick('opus', 'copilot-cli', { source: 'step' }), 'GENERAL');
  assert.equal(pick('Claude Opus 5.5', 'copilot-cli'), 'GENERAL');
  assert.equal(C.resolveModel([{ source: 'agent', value: 'GPT-5' }], 'claude', { general: '' }).skipped.length, 1);
});

test('resolveModel matches the team list and accepts exact step ids', () => {
  assert.equal(pick('Claude Opus 5.5', 'copilot-cli', { known: ['claude-opus-5.5'] }), 'claude-opus-5.5');
  assert.equal(pick('my-deployment', 'azure', { source: 'step' }), 'my-deployment');
  assert.equal(pick('llama3.1', 'ollama', { source: 'step' }), 'llama3.1');
});

test('resolveModel: first usable preference wins and force ignores them all', () => {
  const prefs = [{ source: 'step', value: 'GPT-5' }, { source: 'agent', value: 'Claude Opus 5.5' }];
  assert.deepEqual([C.resolveModel(prefs, 'claude', { general: 'haiku' }).model, C.resolveModel(prefs, 'claude', { general: 'haiku' }).source], ['claude-opus-5-5', 'agent']);
  assert.equal(C.resolveModel(prefs, 'claude', { general: 'haiku', force: true }).model, 'haiku');
});

test('modelList uses the workspace list, then the defaults', () => {
  assert.ok(C.modelList(makeLib(), 'claude-cli').includes('opus'));
  assert.deepEqual(C.modelList(makeLib([], { models: { claude: ['x'] } }), 'claude-code'), ['x']);
  assert.deepEqual(C.modelList(makeLib(), 'copilot-cli'), []);
});

/* ---------- resuming ---------- */
const reviewWorkflow = () => {
  const wf = loopWorkflow();
  wf.nodes[2] = { id: 'tests', type: 'human', title: 'Approve' };
  wf.nodes.splice(3, 0, { id: 'ship', type: 'step', title: 'Ship', instructions: 'Ship it' });
  wf.edges = [{ id: 'e1', from: 'start', to: 'fix' }, { id: 'e2', from: 'fix', to: 'tests' }, { id: 'e3', from: 'tests', to: 'fix', label: 'changes' }, { id: 'e4', from: 'tests', to: 'ship', label: 'approved' }, { id: 'e5', from: 'ship', to: 'end' }];
  return wf;
};
const nobody = async () => { throw C.pendingReviewError('No terminal'); };
const saved = (run) => JSON.parse(JSON.stringify(run)); // as read from run.json
const counter = (extra) => { const calls = []; return { calls, hooks: { llm: async (c) => { calls.push(c.title); return 'out ' + calls.length; }, ...extra } }; };

test('an approved run continues without repeating the steps before the review', async () => {
  const wf = reviewWorkflow(); const a = counter({ human: nobody });
  const stopped = saved(await C.runWorkflow(makeLib(), wf, { x: '1' }, a.hooks));
  assert.equal(stopped.pending.title, 'Approve');
  const b = counter({ human: async () => ({ approved: true, notes: 'fine' }) });
  const run = await C.runWorkflow(makeLib(), wf, null, b.hooks, stopped);
  assert.equal(run.status, 'completed');
  assert.deepEqual(b.calls, ['Ship']);
  assert.deepEqual(run.steps.map((s) => s.nodeId), ['start', 'fix', 'tests', 'ship', 'end']);
  assert.equal(run.steps[2].notes, 'fine'); assert.equal(run.steps[2].attempt, 1);
  assert.deepEqual(run.inputs, { x: '1' });
  assert.equal(run.state, undefined); assert.equal(run.pending, undefined); assert.equal(run.error, undefined);
});
test('requested changes go back with the comment and stop at the review again', async () => {
  const wf = reviewWorkflow(); const stopped = saved(await C.runWorkflow(makeLib(), wf, {}, counter({ human: nobody }).hooks));
  let first = true; const prompts = [];
  const run = await C.runWorkflow(makeLib(), wf, null, { llm: async (c) => { prompts.push(c.full); return 'again'; }, human: async () => { if (first) { first = false; return { approved: false, notes: 'Shorter please' }; } return nobody(); } }, stopped);
  assert.equal(run.status, 'pending-review');
  assert.equal(prompts.length, 1); assert.match(prompts[0], /Shorter please/);
  assert.equal(run.steps.at(-1).attempt, 2);
  assert.equal((await C.runWorkflow(makeLib(), wf, null, counter({ human: async () => ({ approved: true }) }).hooks, saved(run))).status, 'completed');
});
test('the iteration limit also counts the iterations before resuming', async () => {
  const wf = reviewWorkflow(); let run = await C.runWorkflow(makeLib(), wf, {}, counter({ human: nobody }).hooks);
  for (let i = 0; i < 10 && run.status === 'pending-review'; i++) {
    let first = true;
    run = await C.runWorkflow(makeLib(), wf, null, counter({ human: async () => { if (first) { first = false; return { approved: false, notes: 'no' }; } return nobody(); } }).hooks, saved(run));
  }
  assert.equal(run.status, 'error'); assert.match(run.error, /5 iterations/);
  assert.match(C.resumeProblem(wf, run), /cannot be resumed/);
});
test('a failed step can be retried', async () => {
  const wf = reviewWorkflow();
  const run = saved(await C.runWorkflow(makeLib(), wf, {}, { human: async () => ({ approved: true }), llm: async (c) => { if (c.title === 'Ship') throw new Error('rate limit'); return 'x'; } }));
  assert.equal(run.status, 'error');
  const b = counter(); const again = await C.runWorkflow(makeLib(), wf, null, b.hooks, run);
  assert.equal(again.status, 'completed'); assert.deepEqual(b.calls, ['Ship']);
});
test('a condition nobody could answer resumes without asking the AI again', async () => {
  const wf = loopWorkflow(); wf.nodes[2] = { id: 'tests', type: 'condition', title: 'Which' };
  const a = counter({ choose: nobody }); const stopped = saved(await C.runWorkflow(makeLib(), wf, {}, a.hooks));
  assert.deepEqual(stopped.pending.options, ['fail', 'pass']);
  const b = counter({ choose: async ({ edges }) => edges[1] });
  assert.equal((await C.runWorkflow(makeLib(), wf, null, b.hooks, stopped)).status, 'completed'); assert.deepEqual(b.calls, []);
});
test('a run is refused when the graph changed, not when a text did', async () => {
  const wf = reviewWorkflow(); const stopped = saved(await C.runWorkflow(makeLib(), wf, {}, counter({ human: nobody }).hooks));
  wf.nodes[1].instructions = 'Other words'; assert.equal(C.resumeProblem(wf, stopped), '');
  wf.edges.pop(); assert.match(C.resumeProblem(wf, stopped), /changed/);
  await assert.rejects(C.runWorkflow(makeLib(), wf, null, {}, stopped), /changed/);
  assert.match(C.resumeProblem(reviewWorkflow(), { ...stopped, state: undefined }), /did not save/);
});
