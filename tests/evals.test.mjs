import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const E = createRequire(import.meta.url)('../assets/js/evals.js');

const skill = (body = 'v0') => ({ type: 'skill', id: 's', name: 'S', description: 'Does S', body });
const suite = (over = {}) => Object.assign({
  target: 90,
  cases: [
    { id: 'one', prompt: 'P1', checks: [{ type: 'contains', value: 'GOOD' }, { type: 'max_words', value: '50' }] },
    { id: 'two', prompt: 'P2', checks: [{ type: 'judge', value: 'is polite' }] },
    { id: 'secret', prompt: 'HOLDOUT-PROMPT', holdout: true, checks: [{ type: 'contains', value: 'GOOD' }] }
  ]
}, over);
/** Fake AI. answers(body, prompt) → text of the run; next: bodies the improver returns in order. */
function fakeAI({ answers, next = [], polite = () => true }) {
  const calls = [];
  const llm = async (c) => {
    calls.push(c);
    if (c.role === 'judge') return '```json\n' + JSON.stringify({ results: [{ id: 1, pass: polite(c.user), reason: 'because' }] }) + '\n```';
    if (c.role === 'improve') return `<summary>change</summary>\n<skill_body>\n${next.shift() ?? 'same'}\n</skill_body>`;
    const m = c.system.match(/v\d+/);
    return answers(m ? m[0] : null, c.user);
  };
  return { llm, calls };
}

test('deterministic checks', () => {
  const ok = (type, value, text) => E.runCheck({ type, value }, text).pass;
  assert.equal(ok('contains', 'Hello', 'well HELLO there'), true);
  assert.equal(ok('not_contains', 'bug', 'a bug'), false);
  assert.equal(ok('regex', '^feat(\\(.+\\))?: ', 'x\nfeat(a): b'), true);
  assert.equal(ok('not_regex', '\\.$', 'feat: b'), true);
  assert.equal(ok('max_words', '2', 'one two three'), false);
});

test('validateSuite reports what cannot be evaluated', () => {
  const errs = (s) => E.validateSuite(s).filter((i) => i.level === 'error').length;
  assert.equal(errs(suite()), 0);
  assert.ok(errs({ cases: [] }));
  assert.ok(errs(suite({ cases: [{ id: 'a', prompt: 'x', holdout: true, checks: [{ type: 'contains', value: 'a' }] }] })), 'only holdout cases');
  assert.ok(errs(suite({ cases: [{ id: 'a', prompt: 'x', checks: [{ type: 'regex', value: '(' }] }] })));
  assert.ok(errs(suite({ cases: [{ id: 'a', prompt: 'x', checks: [] }] })));
});

test('evaluateSuite scores with and without the skill', async () => {
  const ai = fakeAI({ answers: (v) => v ? 'GOOD' : 'bad' });
  const r = await E.evaluateSkill(skill(), suite(), {}, ai);
  assert.equal(r.skill.score, 100);
  assert.equal(r.baseline.score, 50); // case one 50 %, two 100 %, secret 0 %
  assert.equal(r.calls, 8);
  assert.equal(E.estimateCalls(suite()).evaluate, 8);
});

test('the loop keeps the best version, reaches the target and passes the holdout', async () => {
  const ai = fakeAI({ answers: (v) => v === 'v2' ? 'GOOD' : 'bad', next: ['v1', 'v2'] });
  const r = await E.improveSkill(skill(), suite(), { patience: 3 }, ai);
  assert.equal(r.status, 'target');
  assert.equal(r.best.body, 'v2');
  assert.deepEqual([r.holdout.before, r.holdout.after], [0, 100]);
  assert.equal(r.accepted, true);
});

test('the improver never sees holdout cases', async () => {
  const ai = fakeAI({ answers: () => 'bad', next: ['v1', 'v2', 'v3'] });
  await E.improveSkill(skill(), suite(), {}, ai);
  const seen = ai.calls.filter((c) => c.role === 'improve');
  assert.ok(seen.length);
  assert.ok(seen.every((c) => !(c.system + c.user).includes('HOLDOUT-PROMPT') && !(c.system + c.user).includes('secret')));
});

test('a plateau stops the loop and proposes nothing', async () => {
  const ai = fakeAI({ answers: () => 'bad', next: ['v1', 'v2', 'v3', 'v4'] });
  const r = await E.improveSkill(skill(), suite(), { patience: 2, maxRounds: 5 }, ai);
  assert.equal(r.status, 'plateau');
  assert.equal(r.rounds.length, 3); // original + 2
  assert.equal(r.best.body, 'v0');
  assert.equal(r.accepted, false);
});

test('a version that gets worse on the holdout is not accepted', async () => {
  const ai = fakeAI({ answers: (v, user) => user.includes('HOLDOUT') ? (v === 'v0' ? 'GOOD' : 'bad') : (v === 'v1' ? 'GOOD' : 'bad'), next: ['v1'] });
  const r = await E.improveSkill(skill(), suite(), {}, ai);
  assert.equal(r.best.body, 'v1');
  assert.equal(r.accepted, false);
  assert.match(r.reason, /holdout/);
});

test('the call budget is never exceeded', async () => {
  const ai = fakeAI({ answers: () => 'bad', next: ['v1', 'v2', 'v3', 'v4'] });
  const r = await E.improveSkill(skill(), suite(), { patience: 9, maxRounds: 9, maxCalls: 14 }, ai);
  assert.equal(r.status, 'budget');
  assert.ok(ai.calls.length <= 14, String(ai.calls.length));
  await assert.rejects(E.improveSkill(skill(), suite(), { maxCalls: 3 }, ai), /at least/);
});

test('a judge that answers nonsense twice is an error, not a failed criterion', async () => {
  const ai = fakeAI({ answers: () => 'GOOD' });
  const llm = (c) => c.role === 'judge' ? Promise.resolve('no idea') : ai.llm(c);
  await assert.rejects(E.evaluateSkill(skill(), suite(), {}, { llm }), /judge/i);
});

test('an engine error in a round ends in error and proposes nothing', async () => {
  const ai = fakeAI({ answers: () => 'bad' });
  const llm = (c) => c.role === 'improve' ? Promise.reject(new Error('offline')) : ai.llm(c);
  const r = await E.improveSkill(skill(), suite(), {}, { llm });
  assert.equal(r.status, 'error');
  assert.equal(r.error, 'offline');
  assert.equal(r.accepted, false);
});

test('applyBody bumps the version and lineDiff marks the changes', () => {
  const it = E.applyBody(Object.assign(skill(), { version: '1.0.9' }), 'new');
  assert.equal(it.version, '1.0.10');
  assert.equal(it.body, 'new');
  assert.deepEqual(E.lineDiff('a\nb\nc', 'a\nx\nc').map((d) => d.op + d.text), [' a', '-b', '+x', ' c']);
});

test('the proposal keeps the final line break of the skill', async () => {
  const ai = fakeAI({ answers: (v) => v === 'v1' ? 'GOOD' : 'bad', next: ['v1'] });
  const r = await E.improveSkill(skill('v0\n'), suite(), {}, ai);
  assert.equal(r.best.body, 'v1\n');
});
