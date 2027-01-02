// Checks that name the folders of the run: CLI and bridge, with files that exist only in the run
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const C = createRequire(import.meta.url)('../assets/js/core.js');
const CLI = fileURLToPath(new URL('../cli/aic.mjs', import.meta.url));

test('input files go back to files, in the folder of their input', () => {
  const files = [{ path: 'a/map.json', content: '{"x": 1}\n' }, { path: 'notes.md', content: '```js\n1\n```\n' }];
  const v = C.fileValue(files, {}, []);
  assert.deepEqual(C.inputFiles({ maps: v, name: 'text' }), files.map((f) => ({ path: 'maps/' + f.path, content: f.content })));
});
test('only the three folders are replaced, and as variables', () => {
  assert.equal(C.checkCommandLine('x "{{run_files}}" {{client}} {{project_dir}}'), 'x "${AIC_RUN_FILES}" {{client}} ${AIC_PROJECT_DIR}');
  assert.equal(C.checkCommandLine('x "{{run_inputs}}"', true), 'x "%AIC_RUN_INPUTS%"');
});

const setup = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aic-dirs $(touch pwned) '));
  const P = path.join(dir, 'projects', 'squad'); const put = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
  put(path.join(dir, 'library', 'ai-center.json'), '{}'); put(path.join(P, 'project.json'), '{"name":"Squad"}');
  put(path.join(P, 'show.mjs'), "import fs from 'node:fs'; const [a, b] = process.argv.slice(2); console.log('FILES', a, JSON.stringify(fs.readdirSync(a, { recursive: true }).sort()), 'INPUTS', JSON.stringify(fs.readdirSync(b, { recursive: true }).sort()));");
  put(path.join(P, 'workflows', 'w.workflow.json'), JSON.stringify({ name: 'W', description: 'Test', inputs: [{ name: 'docs', type: 'files' }], nodes: [{ id: 's', type: 'start', title: 'Start' }, { id: 'c', type: 'check', title: 'C', command: 'node "{{project_dir}}/show.mjs" "{{run_files}}" "{{run_inputs}}"' }, { id: 'e', type: 'end', title: 'End' }], edges: [{ id: '1', from: 's', to: 'c' }, { id: '2', from: 'c', to: 'e' }] }));
  put(path.join(dir, 'in', 'one.md'), 'hello\n');
  return dir;
};
const gone = (text) => { const m = text.match(/FILES (\S*aic-check-\S+)/); assert.ok(m, text); assert.equal(fs.existsSync(path.dirname(m[1])), false); };

test('CLI: the check reads the inputs of the run, and the copies are deleted', () => {
  const dir = setup();
  const r = spawnSync(process.execPath, [CLI, 'run', 'w', '--project', 'squad', '--lib', path.join(dir, 'library'), '--runs', path.join(dir, 'runs'), '--cwd', dir, '--read-only', '--input', 'docs=@' + path.join(dir, 'in') + '/'], { encoding: 'utf8', cwd: dir });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /INPUTS \["docs",.*one\.md"\]/); gone(r.stdout);
  assert.equal(fs.existsSync(path.join(dir, 'pwned')), false);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('bridge: the page sends the files, and a path cannot leave the folder', async () => {
  const dir = setup(); const port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn(process.execPath, [CLI, 'serve', '--port', String(port), '--lib', path.join(dir, 'library'), '--cwd', dir], { stdio: 'ignore' });
  try {
    const url = `http://localhost:${port}`;
    for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    const r = await fetch(url + '/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: 'squad', workflow: 'w', node: 'c', files: [{ path: 'x/y.json', content: '{}' }, { path: '../../escaped.txt', content: 'no' }, null], inputs: 'bad' }) });
    const text = await r.text();
    assert.match(text, /x\/y\.json/); assert.doesNotMatch(text, /escaped/); gone(text);
  } finally { p.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a human review with context "all" shows the newest version of every result first', async () => {
  const nodes = [{ id: 's', type: 'start', title: 'S' }, { id: 'a', type: 'step', title: 'Draft', instructions: 'x', outputKey: 'doc' }, { id: 'b', type: 'step', title: 'Fixed', instructions: 'x', outputKey: 'doc' }, { id: 'o', type: 'step', title: 'Other', instructions: 'x' }, { id: 'c', type: 'check', title: 'Check', command: 'x' }, { id: 'h', type: 'human', title: 'H', context: 'all' }, { id: 'e', type: 'end', title: 'E' }];
  const edges = [['s', 'a'], ['a', 'b'], ['b', 'o'], ['o', 'c'], ['c', 'h', 'pass'], ['c', 'h', 'fail'], ['h', 'e']].map(([from, to, label], i) => ({ id: 'e' + i, from, to, label }));
  const see = async (context) => { let text; await C.runWorkflow({ config: {}, items: [] }, { id: 'w', type: 'workflow', name: 'W', inputs: [], nodes: nodes.map((n) => n.id === 'h' ? { ...n, context } : n), edges }, {}, { llm: async (p, { node }) => 'result of ' + node.title, exec: async () => ({ code: 0, output: '' }), human: async (x) => { text = x.context; return { approved: true }; } }); return [...text.matchAll(/^### (.*)$/gm)].map((m) => m[1]); };
  assert.deepEqual(await see('all'), ['Check', 'Other', 'Fixed']);
  assert.deepEqual(await see('prev'), ['Check']);
});
