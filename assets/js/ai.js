/* AI Center · ai.js — generate library items (prompts, agents, skills…) and workflows with an AI engine */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, btn, toast, modal, copy, typeColor } = AIC;
  const C = AIC.core;
  const S = AIC.store;
  const V = (AIC.views = AIC.views || {});

  const ENGINES = [
    { value: 'copilot-cli', label: '🐙 GitHub Copilot CLI (your Copilot plan)' },
    { value: 'claude-cli', label: '✳️ Claude Code (your Claude Pro/Max/Ultra plan)' },
    { value: 'codex-cli', label: '⬛ Codex CLI (your ChatGPT plan)' },
    { value: 'anthropic', label: '🟣 Anthropic API' },
    { value: 'openai', label: '🟢 OpenAI-compatible (OpenAI API, Ollama…)' },
    { value: 'azure', label: '🔷 Azure OpenAI' },
    { value: 'manual', label: '✋ Manual: copy the prompt, paste the answer' }
  ];


  /** Engine settings shared with the Runner (S.prefs.llm). */
  function engineConfig() {
    const cfg = Object.assign({ provider: 'copilot-cli', model: '', baseUrl: '', apiKey: '', apiVersion: '2024-10-21', remember: false, cwd: '' }, S.prefs.llm);
    if (!ENGINES.some((e) => e.value === cfg.provider)) cfg.provider = 'copilot-cli';
    return cfg;
  }
  function saveEngine(cfg) { Object.assign(S.prefs.llm, cfg); S.savePrefs(); }

  /** Compact engine picker; mutates cfg. */
  function enginePanel(cfg) {
    const box = h('div', { class: 'col', style: { gap: '8px' } });
    const fields = h('div', { class: 'col', style: { gap: '8px' } });
    const sel = h('select', { onchange: (e) => { cfg.provider = e.target.value; draw(); } }, ...ENGINES.map((e) => h('option', { value: e.value, selected: e.value === cfg.provider }, e.label)));
    const inp = (label, key, opts) => h('div', { class: 'field', style: { margin: 0 } }, h('div', { class: 'lbl' }, label),
      h('input', Object.assign({ type: 'text', value: cfg[key] || '', oninput: (e) => { cfg[key] = e.target.value; } }, opts || {})));
    function draw() {
      fields.innerHTML = '';
      const p = cfg.provider;
      if (V.AGENT_ENGINES[p]) fields.append(V.bridgeStatus(p), inp('Model (optional)', 'model', { placeholder: V.AGENT_ENGINES[p].modelHint }));
      if (p === 'openai') fields.append(inp('Base URL', 'baseUrl', { placeholder: 'https://api.openai.com/v1 · http://localhost:11434/v1 (Ollama)' }));
      if (p === 'azure') fields.append(inp('Endpoint', 'baseUrl', { placeholder: 'https://my-resource.openai.azure.com' }));
      if (p === 'anthropic' || p === 'openai' || p === 'azure') {
        fields.append(inp(p === 'azure' ? 'Deployment' : 'Model', 'model', { placeholder: p === 'anthropic' ? 'claude-sonnet-5-5' : p === 'azure' ? 'gpt-4o' : 'gpt-4.1' }));
        fields.append(inp('API key', 'apiKey', { type: 'password', autocomplete: 'off', placeholder: 'Stays in this browser' }),
          h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: cfg.remember, onchange: (e) => { cfg.remember = e.target.checked; } }), 'Remember the key in this browser'));
      }
    }
    draw();
    box.append(h('div', { class: 'field', style: { margin: 0 } }, h('div', { class: 'lbl' }, 'AI engine'), sel, h('div', { class: 'help' }, 'Shared with the Runner. The three CLIs use your own subscription (no API billing) through node cli/aic.mjs serve.')), fields);
    return box;
  }

  /** Calls the engine (not manual). Tools are off unless opts.allowTools (agent CLIs only). */
  async function callEngine(cfg, composed, signal, opts) {
    if ((cfg.provider === 'anthropic' || cfg.provider === 'azure') && !cfg.apiKey) throw new Error('Enter the API key');
    saveEngine(cfg);
    return V.callLLM(Object.assign({}, cfg, { allowAllTools: !!(opts && opts.allowTools) }), composed, signal);
  }

  /**
   * Generic «generate with AI» dialog.
   * opts: { title, intro, label, placeholder, initial, build(request) → {system,user}, apply(text) → error string | undefined }
   */
  function aiDialog(opts) {
    const cfg = engineConfig();
    const req = h('textarea', { rows: 5, placeholder: opts.placeholder || '', value: opts.initial || '' });
    const status = h('div');
    const manualBox = h('div', { class: 'hidden' });
    let ctrl = null;
    const preview = promptPreview(() => opts.build(req.value.trim()));
    req.addEventListener('input', () => preview.refresh());
    const composed = () => {
      const p = preview.get();
      return { title: opts.title, system: p.system, user: p.user, full: `${p.system}\n\n---\n\n${p.user}`, agent: null, skills: [], files: [] };
    };
    const useAnswer = async (text, close) => {
      const err = await opts.apply(text);
      if (err === false) { status.innerHTML = ''; status.append(h('div', { class: 'callout small' }, 'ℹ', h('div', null, opts.discarded || 'Nothing applied. Change the request and generate again.'))); return false; }
      if (err) { status.innerHTML = ''; status.append(h('div', { class: 'callout err small' }, '⚠', h('div', null, err))); return false; }
      close();
      return true;
    };
    const m = modal({
      title: opts.title, titleIcon: '✨', size: 'wide',
      body: h('div', { class: 'col', style: { gap: '12px' } },
        opts.intro ? h('div', { class: 'muted small' }, opts.intro) : null,
        h('div', { class: 'field', style: { margin: 0 } }, h('div', { class: 'lbl' }, opts.label || 'What do you need?'), req),
        preview.el,
        h('div', { class: 'card card-pad' }, enginePanel(cfg)),
        manualBox, status),
      foot: (close) => [
        btn('Cancel', () => { if (ctrl) ctrl.abort(); close(); }, { cls: 'ghost' }),
        btn('Generate', async (e) => {
          if (!req.value.trim() && !preview.isEdited()) { toast('Describe what you need', 'err'); req.focus(); return; }
          const c = composed();
          if (cfg.provider === 'manual') {
            saveEngine(cfg);
            const ans = h('textarea', { rows: 8, class: 'code', placeholder: 'Paste the AI answer here…' });
            manualBox.classList.remove('hidden'); manualBox.innerHTML = '';
            manualBox.append(h('div', { class: 'card card-pad col', style: { gap: '8px' } },
              h('div', { class: 'row wrap' }, h('b', null, '1. Copy the prompt into your AI'), h('div', { class: 'grow' }), btn('Copy prompt', () => copy(c.full, 'Prompt copied: paste it into your AI'), { cls: 'sm primary', icon: 'copy' })),
              h('b', null, '2. Paste its answer'), ans,
              h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, btn('Use this answer', () => { if (!ans.value.trim()) { toast('Paste the answer', 'err'); return; } useAnswer(ans.value, close); }, { cls: 'primary sm', icon: 'check' }))));
            return;
          }
          const b = e.currentTarget; b.disabled = true;
          ctrl = new AbortController();
          status.innerHTML = '';
          status.append(h('div', { class: 'callout small' }, h('span', { class: 'spinner' }), h('div', null, 'Generating with ', h('b', null, (ENGINES.find((x) => x.value === cfg.provider) || {}).label || cfg.provider), '… this can take a minute.')));
          try {
            const text = await callEngine(cfg, c, ctrl.signal);
            await useAnswer(text || '', close);
          } catch (err) {
            if (err.name === 'AbortError') return;
            status.innerHTML = '';
            status.append(h('div', { class: 'callout err small' }, '⛔', h('div', null, err.message)));
          } finally { b.disabled = false; ctrl = null; }
        }, { cls: 'primary', icon: 'sparkle' })
      ]
    });
    setTimeout(() => req.focus(), 30);
    return m;
  }

  /* ---------- generator templates (editable in the library) ---------- */
  /**
   * The prompts that create items and workflows are Prompt items tagged GENERATOR_TAG, so the team can
   * read and edit them like any other prompt. The body is "system --- user" (first line that is only ---).
   * If a template is missing or deprecated, the built-in default below is used.
   */
  const GENERATOR_TAG = 'ai-center-generator';
  const DEFAULT_ITEM_TEMPLATE = `You are an expert in designing reusable AI assets for a team library called AI Center. You write clear, practical, production-quality content in English.

{{team_rules}}

---

{{task}}

**What a {{type}} is**: {{type_help}}

**Best practices for a {{type}}** (follow all of them):
{{best_practices}}

**Request**:
"""
{{request}}
"""

{{reference}}

{{output_format}}`;
  const DEFAULT_WORKFLOW_TEMPLATE = `You design AI Center workflows. Answer only with JSON.

---

You are an expert in designing processes with AI agents. Design a workflow for AI Center with this goal:

"""{{goal}}"""

Prefer these existing pieces (by id):

{{catalog}}

Rules: use only existing ids (or leave the field empty) and follow these best practices:
{{best_practices}}

{{output_format}}`;
  const DEFAULT_WORKFLOW_EDIT_TEMPLATE = `You edit AI Center workflows. Answer only with JSON.

---

You are an expert in designing processes with AI agents. Change this AI Center workflow following the request.

**Request**:
"""{{request}}"""

**Current workflow** (keep the ids of the nodes you keep and change only what the request needs):
\`\`\`json
{{current}}
\`\`\`

Prefer these existing pieces (by id):

{{catalog}}

Follow these best practices:
{{best_practices}}

{{output_format}}`;
  const itemTemplateIds = (type) => ['ai-center-generate-' + type, 'ai-center-generate-item'];
  const WORKFLOW_TEMPLATE_IDS = ['ai-center-design-workflow'];
  const WORKFLOW_EDIT_TEMPLATE_IDS = ['ai-center-edit-workflow'];
  const teamRules = () => {
    const globals = S.all('instruction').filter((i) => i.global).map((i) => i.body.trim()).join('\n\n');
    return globals ? '# Team rules\n\n' + globals : '';
  };
  /** First library template found (not deprecated) among ids, or null. */
  function findTemplate(ids) {
    for (const id of ids) {
      const it = S.get('prompt', id);
      if (it && it.status !== 'deprecated' && String(it.body || '').trim()) return it;
    }
    return null;
  }
  /** Renders a generator template → { system, user, template } (template = library item used, or null). */
  function renderTemplate(ids, fallback, ctx) {
    const tpl = findTemplate(ids);
    let body = tpl ? tpl.body : fallback;
    // The output contract is what the app parses: keep it even if someone removes it from the template
    if (ctx.output_format && !/\{\{\s*output_format\s*\}\}/.test(body)) body = body.replace(/\s*$/, '') + '\n\n{{output_format}}';
    const fill = (t) => C.render(t, ctx, { fallback: (name, ph, m) => (Object.prototype.hasOwnProperty.call(ctx, name) ? '' : m) })
      .replace(/\n{3,}/g, '\n\n').trim();
    const parts = String(body).split(/^-{3,}[ \t]*$/m);
    const system = parts.length > 1 ? fill(parts[0]) : '';
    const user = fill(parts.length > 1 ? parts.slice(1).join('---') : parts[0]);
    return { system: system || 'You are a helpful expert assistant.', user, template: tpl ? { id: tpl.id, name: tpl.name } : null };
  }
  /* Library pieces a workflow design may propose to create (instructions are not attached to nodes) */
  const NEW_ITEM_TYPES = ['agent', 'prompt', 'skill', 'knowledge', 'mcp', 'hook'];
  /** Node field → library type of the ids it holds. */
  const NODE_REFS = { agent: 'agent', prompt: 'prompt', skills: 'skill', knowledge: 'knowledge', mcp: 'mcp', hooks: 'hook' };
  /** One line per field of a type, for the newItems contract (ids are listed in the catalog, not here). */
  function briefFields(type) {
    return C.FIELDS[type].filter((f) => !SKIP.has(f.key) && f.kind !== 'readonly' && f.kind !== 'combo' && f.key !== 'name' && f.key !== 'description')
      .map((f) => {
        const spec = f.kind === 'ref' ? 'id of a ' + f.ref + ' (existing or new) or ""' : f.kind === 'refs' ? 'array of ' + f.ref + ' ids (existing or new)' : fieldSpec(f);
        return `\`${f.key}\` (${spec})`;
      }).join(', ');
  }
  function workflowCatalog() {
    const cat = (t) => S.all(t).filter((i) => !C.arr(i.tags).includes(GENERATOR_TAG)).map((i) => `- ${i.id}: ${i.name} — ${i.description}`).join('\n') || '- (none)';
    return [['Agents', 'agent'], ['Prompts', 'prompt'], ['Skills', 'skill'], ['Knowledge', 'knowledge'], ['MCP servers', 'mcp'], ['Hooks', 'hook']].map(([l, t]) => `## ${l}\n${cat(t)}`).join('\n\n');
  }
  function workflowOutputFormat() {
    const types = NEW_ITEM_TYPES.map((t) => `- **${t}**: ${briefFields(t) || '(no extra fields)'}. \`body\`: ${C.BODY_LABEL[t]}. ${GUIDE[t] || ''}`).join('\n');
    return `Return ONLY valid JSON with this shape (no extra text):
{
  "name": "…", "description": "…", "icon": "🔀",
  "hooks": ["<guardrail hook id: applies to every agent step>"],
  "inputs": [{"name": "snake_case", "label": "…", "description": "…", "required": true}],
  "nodes": [
    {"id": "start", "type": "start", "title": "Start"},
    {"id": "n1", "type": "step", "title": "…", "agent": "<agent id>", "prompt": "<optional prompt id>", "skills": ["<id>"], "knowledge": ["<id>"], "mcp": ["<id>"], "hooks": ["<step hook id>"], "instructions": "Use {{input}} and {{output_of_another_step}}", "deliverable": "…", "outputKey": "snake_case"},
    {"id": "h1", "type": "human", "title": "Review of …", "instructions": "…"},
    {"id": "c1", "type": "condition", "title": "…", "question": "…"},
    {"id": "k1", "type": "check", "title": "Run tests", "command": "npm test"},
    {"id": "end", "type": "end", "title": "End", "deliverable": "…"}
  ],
  "edges": [{"from": "start", "to": "n1"}, {"from": "c1", "to": "n2", "label": "yes"}, {"from": "h1", "to": "n1", "label": "changes"}, {"from": "k1", "to": "h1", "label": "pass"}, {"from": "k1", "to": "n1", "label": "fail"}],
  "newItems": [{"type": "agent", "id": "kebab-case-id", "name": "…", "description": "…", "icon": "🤖", "tags": ["…"], "body": "…"}]
}

**Reuse first.** Reference existing pieces by their id. Only when a step really needs a piece that does not exist (an agent role, a prompt, a skill, reference knowledge, an MCP server or a hook), add it to "newItems" with a new kebab-case id and reference that id from the nodes. Propose few, focused pieces (usually 0-4); the team reviews and accepts each one before it is created. Never put real secrets in them. Write each body complete and production-ready, following the best practices of its type. Fields per type (all optional except type, id, name, description and body):
${types}`;
  }
  /** Workflow as the AI sees it when editing: no canvas positions or edge ids. */
  function workflowForAI(wf) {
    return {
      name: wf.name, description: wf.description, icon: wf.icon, hooks: C.arr(wf.hooks), inputs: wf.inputs || [],
      nodes: (wf.nodes || []).map((n) => { const o = Object.assign({}, n); delete o.x; delete o.y; return o; }),
      edges: (wf.edges || []).map((e) => { const o = { from: e.from, to: e.to }; if (e.label) o.label = e.label; return o; })
    };
  }
  /** Prompt to design a workflow (no current) or to change one (current = the workflow being edited). */
  function workflowPrompt(goal, current) {
    const ctx = { catalog: workflowCatalog(), team_rules: teamRules(), best_practices: bpList('workflow'), output_format: workflowOutputFormat() };
    if (current) return renderTemplate(WORKFLOW_EDIT_TEMPLATE_IDS, DEFAULT_WORKFLOW_EDIT_TEMPLATE, Object.assign(ctx, { request: goal || '(describe the change)', current: JSON.stringify(workflowForAI(current), null, 2) }));
    return renderTemplate(WORKFLOW_TEMPLATE_IDS, DEFAULT_WORKFLOW_TEMPLATE, Object.assign(ctx, { goal: goal || '(describe the process)' }));
  }

  /* ---------- workflow proposals: the AI answer, checked and ready for review ---------- */
  /** Renames/removes ids in the node reference fields. map(type, id) → id | '' (remove). */
  function mapNodeRefs(nodes, map) {
    nodes.forEach((n) => Object.entries(NODE_REFS).forEach(([key, type]) => {
      if (!(key in n)) return;
      if (Array.isArray(n[key])) n[key] = C.uniq(n[key].map((id) => map(type, String(id))));
      else if (n[key]) n[key] = map(type, String(n[key]));
    }));
  }
  /**
   * Parses the AI answer into { wf, base, items, reused, changes }.
   * base = the workflow being edited (null when designing a new one). items = proposed new library pieces:
   * [{ key, item, usedBy }]; reused = proposals dropped because that id already exists in the library.
   */
  function workflowProposal(text, base) {
    const data = C.parseLooseJson(text);
    if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.nodes)) throw new Error('The JSON has no "nodes" list: it must be the workflow object');
    // 1. New pieces: final ids first (unique in the library and among themselves), then the validated fields
    const raws = (Array.isArray(data.newItems) ? data.newItems : []).filter((r) => r && typeof r === 'object' && NEW_ITEM_TYPES.includes(String(r.type || '').toLowerCase()) && String(r.name || '').trim());
    const rename = {}; const known = {}; const reused = []; const taken = new Set();
    const planned = [];
    raws.forEach((r) => {
      const type = String(r.type).toLowerCase();
      const asked = C.slugify(r.id || r.name);
      if (S.get(type, asked)) { reused.push(type + ':' + asked); return; }
      let id = asked; let i = 2;
      while (S.get(type, id) || taken.has(type + ':' + id)) id = asked + '-' + i++;
      taken.add(type + ':' + id);
      rename[type + ':' + asked] = id;
      if (r.id && String(r.id) !== asked) rename[type + ':' + String(r.id)] = id;
      (known[type] = known[type] || new Set()).add(id);
      planned.push({ type, id, raw: r });
    });
    const ren = (type, id) => rename[type + ':' + id] || id;
    const items = [];
    planned.forEach(({ type, id, raw }) => {
      const src = Object.assign({}, raw);
      C.FIELDS[type].forEach((f) => {
        if (f.kind === 'refs' && Array.isArray(src[f.key])) src[f.key] = src[f.key].map((x) => ren(f.ref, String(x)));
        if (f.kind === 'ref' && src[f.key]) src[f.key] = ren(f.ref, String(src[f.key]));
      });
      let patch;
      try { patch = itemPatch(type, src, known); } catch (e) { return; }
      if (!patch.body || !patch.body.trim()) return;
      const item = C.newItem(type, Object.assign({ author: S.prefs.author, area: S.prefs.area, targets: (S.lib.config.defaultTargets || []).slice() }, patch));
      item.id = id; item.status = 'draft';
      items.push({ key: type + ':' + id, item, usedBy: [] });
    });
    // 2. The workflow
    let wf;
    if (base) {
      wf = C.clone(base);
      ['name', 'description', 'icon'].forEach((k) => { if (typeof data[k] === 'string' && data[k].trim()) wf[k] = data[k].trim(); });
      if (Array.isArray(data.inputs)) wf.inputs = data.inputs;
      if (Array.isArray(data.hooks)) wf.hooks = data.hooks.map(String);
      wf.nodes = C.clone(data.nodes);
      wf.edges = Array.isArray(data.edges) ? C.clone(data.edges) : [];
    } else {
      const fresh = C.newItem('workflow', { author: S.prefs.author, area: S.prefs.area }, { lib: S.lib });
      const guard = C.arr(fresh.hooks);
      wf = Object.assign(fresh, C.clone(data), { type: 'workflow', id: '' });
      wf.hooks = C.uniq([...guard, ...C.arr(data.hooks).map(String)]);
    }
    delete wf.newItems;
    C.normalizeItem(wf);
    wf.nodes = wf.nodes.filter((n) => n && typeof n === 'object');
    wf.nodes.forEach((n) => { if (!n.id) n.id = C.uid('n'); n.id = String(n.id); });
    wf.edges = wf.edges.filter((e) => e && e.from && e.to).map((e) => Object.assign({}, e, { id: C.uid('e'), from: String(e.from), to: String(e.to) }));
    mapNodeRefs(wf.nodes, ren);
    wf.hooks = C.uniq(C.arr(wf.hooks).map((id) => ren('hook', id)));
    items.forEach((p) => {
      const [type, id] = p.key.split(':');
      wf.nodes.forEach((n) => Object.entries(NODE_REFS).forEach(([key, t]) => { if (t === type && C.arr(n[key]).includes(id)) p.usedBy.push(n.title || n.id); }));
      if (type === 'hook' && wf.hooks.includes(id)) p.usedBy.push('Guardrail of the workflow');
      items.filter((o) => o !== p).forEach((o) => C.FIELDS[o.item.type].forEach((f) => { if (f.ref === type && C.arr(o.item[f.key]).includes(id)) p.usedBy.push(o.item.name); }));
    });
    // 3. Positions: keep the ones of the nodes that stay, place the new ones next to a neighbour
    if (base) {
      const old = Object.fromEntries((base.nodes || []).map((n) => [n.id, n]));
      wf.nodes.forEach((n) => { if (old[n.id]) { n.x = old[n.id].x; n.y = old[n.id].y; } });
      const maxX = Math.max(0, ...wf.nodes.filter((n) => n.x !== undefined).map((n) => n.x));
      let free = 0;
      for (let pass = 0; pass < 3; pass++) wf.nodes.forEach((n) => {
        if (n.x !== undefined) return;
        const e = wf.edges.find((x) => x.to === n.id && wf.nodes.some((m) => m.id === x.from && m.x !== undefined));
        const prev = e && wf.nodes.find((m) => m.id === e.from);
        if (prev) { n.x = prev.x + 290; n.y = prev.y + 150; }
        else if (pass === 2) { n.x = maxX + 290; n.y = 60 + free++ * 150; }
      });
    } else C.autoLayout(wf);
    return { wf, base: base || null, items, reused, changes: base ? workflowChanges(base, wf) : null };
  }
  /** Human-readable list of what a proposal changes in the current workflow. */
  function workflowChanges(a, b) {
    const out = [];
    const strip = (n) => { const o = Object.assign({}, n); delete o.x; delete o.y; return JSON.stringify(o); };
    const title = (n) => '«' + (n.title || n.id) + '»';
    const A = Object.fromEntries(a.nodes.map((n) => [n.id, n]));
    const B = Object.fromEntries(b.nodes.map((n) => [n.id, n]));
    if (a.name !== b.name) out.push(['~', 'Name: ' + b.name]);
    if (a.description !== b.description) out.push(['~', 'Description updated']);
    b.nodes.filter((n) => !A[n.id]).forEach((n) => out.push(['+', 'New ' + ((C.NODE_TYPES[n.type] || {}).label || n.type).toLowerCase() + ' ' + title(n)]));
    b.nodes.filter((n) => A[n.id] && strip(A[n.id]) !== strip(n)).forEach((n) => out.push(['~', 'Changed ' + title(n)]));
    a.nodes.filter((n) => !B[n.id]).forEach((n) => out.push(['−', 'Removed ' + title(n)]));
    const ek = (e) => e.from + '>' + e.to + '>' + (e.label || '');
    const ea = new Set(a.edges.map(ek)); const eb = new Set(b.edges.map(ek));
    const addE = [...eb].filter((k) => !ea.has(k)).length; const delE = [...ea].filter((k) => !eb.has(k)).length;
    if (addE || delE) out.push(['~', `Connections: ${addE} added, ${delE} removed`]);
    if (JSON.stringify(a.inputs) !== JSON.stringify(b.inputs)) out.push(['~', 'Inputs: ' + (b.inputs.map((i) => i.name).join(', ') || '(none)')]);
    C.arr(b.hooks).filter((x) => !C.arr(a.hooks).includes(x)).forEach((x) => out.push(['+', 'Guardrail hook ' + x]));
    C.arr(a.hooks).filter((x) => !C.arr(b.hooks).includes(x)).forEach((x) => out.push(['−', 'Guardrail hook removed: ' + x + ' (less safety net)']));
    return out;
  }
  /**
   * Shows the proposal and asks to accept it. Checked pieces are saved to the library (draft); references to the
   * unchecked ones are removed. Resolves to the workflow to apply, or null if cancelled.
   * A design without new pieces needs no review (the canvas itself is the preview).
   */
  function reviewWorkflow(p) {
    if (!p.base && !p.items.length) return Promise.resolve(p.wf);
    return new Promise((resolve) => {
      let result = null;
      const chosen = new Set(p.items.map((x) => x.key));
      const sec = (t) => h('div', { class: 'section-title', style: { marginTop: '6px' } }, t);
      const body = h('div', { class: 'col', style: { gap: '10px' } });
      if (p.changes) {
        body.append(sec('🔀 Changes to the workflow'));
        body.append(p.changes.length
          ? h('ul', { class: 'small', style: { margin: 0, paddingLeft: '18px' } }, ...p.changes.map(([k, t]) => h('li', { style: { color: k === '+' ? 'var(--ok)' : k === '−' ? 'var(--err)' : '' } }, t)))
          : h('div', { class: 'muted small' }, 'No changes to the flow.'));
      }
      if (p.items.length) {
        body.append(sec(`🧩 New library pieces (${p.items.length})`),
          h('div', { class: 'muted small' }, 'Checked pieces are created in the library as drafts when you accept. Unchecked ones are not created and the workflow stops using them. You can edit them later like any other item.'));
        p.items.forEach((x) => {
          const it = x.item;
          const T = C.TYPES[it.type];
          const ta = h('textarea', { rows: 12, class: 'code', value: it.body, oninput: (e) => { it.body = e.target.value; } });
          const card = h('div', { class: 'card card-pad col', style: { gap: '6px', borderLeft: '3px solid ' + typeColor(it.type) } },
            h('label', { class: 'row', style: { gap: '8px', alignItems: 'flex-start', cursor: 'pointer' } },
              h('input', { type: 'checkbox', checked: true, style: { marginTop: '4px' }, onchange: (e) => { e.target.checked ? chosen.add(x.key) : chosen.delete(x.key); card.style.opacity = e.target.checked ? '' : '.55'; upd(); } }),
              h('div', { class: 'grow' },
                h('div', { class: 'row wrap', style: { gap: '6px' } }, h('span', null, it.icon || T.icon), h('b', null, it.name), h('span', { class: 'chip' }, T.singular), h('code', { class: 'small' }, it.id)),
                h('div', { class: 'small' }, it.description),
                x.usedBy.length ? h('div', { class: 'muted small' }, 'Used by: ' + C.uniq(x.usedBy).join(', ')) : h('div', { class: 'muted small' }, 'Not used by any node yet'))),
            h('details', null, h('summary', { class: 'small', style: { cursor: 'pointer' } }, 'Review / edit content'), h('div', { style: { marginTop: '6px' } }, ta)));
          body.append(card);
        });
      }
      if (p.reused.length) body.append(h('div', { class: 'muted small' }, 'Already in the library, reused as is: ', ...p.reused.map((k) => h('code', { style: { marginRight: '6px' } }, k))));
      const okBtn = btn('Accept', async () => {
        okBtn.disabled = true;
        try { result = await acceptProposal(p, chosen); m.close(); }
        catch (e) { toast('Error: ' + e.message, 'err'); okBtn.disabled = false; }
      }, { cls: 'primary', icon: 'check' });
      const upd = () => { okBtn.querySelector('span:last-child').textContent = chosen.size ? `Accept and create ${chosen.size} piece${chosen.size > 1 ? 's' : ''}` : 'Accept'; };
      upd();
      const m = modal({
        title: p.base ? 'Review the AI changes' : 'Review the proposed workflow', titleIcon: '🔎', size: 'wide', sticky: true, body,
        foot: (close) => [btn('Discard', () => close(), { cls: 'ghost' }), okBtn],
        onClose: () => resolve(result)
      });
    });
  }
  /** Saves the chosen pieces and drops references to the rejected ones. Returns the workflow to apply. */
  async function acceptProposal(p, chosen) {
    const rejected = new Set(p.items.map((x) => x.key).filter((k) => !chosen.has(k)));
    const keep = (type, id) => (rejected.has(type + ':' + id) ? '' : id);
    const wf = p.wf;
    mapNodeRefs(wf.nodes, keep);
    wf.hooks = C.arr(wf.hooks).filter((id) => keep('hook', id));
    const saved = [];
    for (const x of p.items) {
      if (!chosen.has(x.key)) continue;
      const it = x.item;
      C.FIELDS[it.type].forEach((f) => {
        if (f.kind === 'refs') it[f.key] = C.arr(it[f.key]).filter((id) => keep(f.ref, id));
        if (f.kind === 'ref' && it[f.key]) it[f.key] = keep(f.ref, it[f.key]);
      });
      if (!it.body.endsWith('\n')) it.body += '\n';
      await S.save(it, null, { quiet: true });
      saved.push(it);
    }
    if (saved.length) {
      S.emit('change');
      toast(`🧩 Created ${saved.length} piece${saved.length > 1 ? 's' : ''} in the library: ` + saved.map((i) => i.name).join(', '), 'ok', 5000);
    }
    return wf;
  }
  /** «Edit with AI» for an open workflow. onApply(wf) receives the accepted workflow (pieces already saved). */
  function editWorkflow(current, onApply) {
    return aiDialog({
      title: 'Edit workflow with AI',
      intro: 'Describe the change. The AI rewrites the flow and, if a step needs a piece that the library lacks (agent, prompt, skill, knowledge, MCP server, hook), proposes it. You review every change and accept each new piece before anything is created.',
      label: 'What should change?',
      placeholder: 'e.g. Add a security review before the human approval, and a Check node that runs npm test after implementing with a way back on failure.',
      discarded: 'Proposal discarded: nothing was changed. Adjust the request and generate again.',
      build: (request) => workflowPrompt(request, current),
      apply: async (text) => {
        let p;
        try { p = workflowProposal(text, current); } catch (e) { return 'Could not use the answer: ' + e.message; }
        const wf = await reviewWorkflow(p);
        if (!wf) return false;
        onApply(wf);
        toast('✨ Changes applied: review the canvas and save', 'ok', 4000);
        return undefined;
      }
    });
  }

  /**
   * Collapsible, editable view of the exact prompt sent to the AI.
   * build() → { system, user, template }. get() returns the edited text if the user changed it, else a fresh build.
   */
  function promptPreview(build) {
    let edited = false;
    const sys = h('textarea', { rows: 4, class: 'code', oninput: () => setEdited(true) });
    const usr = h('textarea', { rows: 14, class: 'code', oninput: () => setEdited(true) });
    const src = h('div', { class: 'small muted' });
    const note = h('div', { class: 'small muted hidden' }, '✏️ Edited for this run only: changes to your request no longer update it. ',
      btn('Reset', () => { setEdited(false); refresh(); }, { cls: 'sm ghost' }));
    const details = h('details', { class: 'card card-pad', ontoggle: () => { if (details.open) refresh(); } },
      h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, '🔍 Prompt sent to the AI'),
      h('div', { class: 'col', style: { gap: '8px', marginTop: '10px' } }, src,
        h('div', { class: 'field', style: { margin: 0 } }, h('div', { class: 'lbl' }, 'System'), sys),
        h('div', { class: 'field', style: { margin: 0 } }, h('div', { class: 'lbl' }, 'User'), usr), note));
    function setEdited(v) { edited = v; note.classList.toggle('hidden', !v); }
    function refresh() {
      if (edited || !details.open) return;
      const p = build();
      sys.value = p.system; usr.value = p.user;
      src.innerHTML = '';
      if (p.template) {
        src.append('Built from the library prompt ', h('b', null, p.template.name), ' ', h('code', null, p.template.id), '. ',
          h('a', { href: '#/item/prompt/' + encodeURIComponent(p.template.id), target: '_blank', rel: 'noopener' }, 'Edit the template'), ' to change it for everyone (opens a new tab; reload this one after saving).');
      } else {
        src.append('Built-in template. To customize it for everyone, add a prompt tagged ', h('code', null, GENERATOR_TAG), ' to the library (see docs/FORMAT.md).');
      }
    }
    return {
      el: details, refresh,
      get: () => (edited ? { system: sys.value, user: usr.value } : build()),
      isEdited: () => edited
    };
  }

  const bpList = (type) => C.bestPractices(type).map((r) => '- ' + r).join('\n');

  /* ---------- library items ---------- */
  const SKIP = new Set(['author', 'area', 'updated', 'version', 'status', 'targets', 'model', 'sharepointUrls']);
  const GUIDE = {
    prompt: 'The prompt template in Markdown. Use {{variable}} or {{variable: hint}} placeholders for what the user fills in. Structure it as role, context, task, output format and rules.',
    agent: 'The agent system prompt in Markdown: role, responsibilities, how it works step by step, output format and limits. Do not list its skills, knowledge or MCP tools: they are appended automatically.',
    skill: 'The SKILL.md content without frontmatter: when to use it, a step-by-step procedure, checklists, examples and common mistakes.',
    instruction: 'Rules the AI must always follow, as concise bullet points grouped by topic.',
    knowledge: 'A reference document in Markdown (sections, tables, definitions). Write TODO where you lack real information instead of inventing facts.',
    mcp: 'Usage notes in Markdown: what the server is for, setup, authentication and example requests.',
    hook: 'The bash script (not Markdown), starting with #!/usr/bin/env bash and set -euo pipefail. It reads the event JSON from stdin (Claude Code: tool_name/tool_input; Copilot: toolName/toolArgs; Cursor: command/file_path), exits 0 when it does not apply, and to block exits 2 with the reason on stderr. No jq dependency, no network calls.'
  };
  function fieldSpec(f) {
    const ids = (t) => S.all(t).map((i) => i.id);
    const vals = (o) => o.map((x) => JSON.stringify(x.value)).join(' | ');
    switch (f.kind) {
      case 'emoji': return 'one emoji';
      case 'select': return 'one of ' + vals(f.options);
      case 'multi': return 'array with values from ' + vals(f.options);
      case 'bool': return 'true or false';
      case 'kv': return 'object of string → string' + (f.key === 'env' || f.key === 'headers' ? ' (never real secrets: use "${input:NAME}")' : '');
      case 'ref': return 'one id from [' + ids(f.ref).join(', ') + '] or ""';
      case 'refs': return 'array of ids from [' + ids(f.ref).join(', ') + '] (only relevant ones, may be empty)';
      case 'tags': return 'array of strings' + (f.suggest ? ' from [' + f.suggest.join(', ') + ']' : ' (lowercase tags)');
      case 'list': return 'array of strings';
      default: return 'string';
    }
  }
  function itemPrompt(type, request, current) {
    const T = C.TYPES[type];
    const one = T.singular.toLowerCase();
    const fields = C.FIELDS[type].filter((f) => !SKIP.has(f.key) && f.kind !== 'readonly' && f.kind !== 'combo');
    const example = S.all(type).filter((i) => i.body && (!current || i.id !== current.id)).sort((a, b) => a.body.length - b.body.length)[Math.floor(S.all(type).length / 2)] || S.all(type)[0];
    const hasCurrent = current && (current.name || (current.body && current.body.trim()));
    let reference = '';
    if (hasCurrent) {
      const cur = {};
      fields.forEach((f) => { cur[f.key] = current[f.key]; });
      cur.body = current.body;
      reference = ['**Current version** (keep what is good, change what the request asks):', '```json', JSON.stringify(cur, null, 2), '```'].join('\n');
    } else if (example && example.body) {
      reference = [`**Example of an existing ${one} in this library** (match its style and level of detail, not its topic):`, '```json',
        JSON.stringify({ name: example.name, description: example.description, body: example.body.trim().slice(0, 2500) }, null, 2), '```'].join('\n');
    }
    const F = ['**Fields**:', ''];
    F.push('- `name` (string, required): short title');
    F.push('- `description` (string, required): what it does and when to use it, 1-2 sentences (agents read it to decide when to apply it)');
    fields.filter((f) => f.key !== 'name' && f.key !== 'description').forEach((f) => F.push(`- \`${f.key}\` (${fieldSpec(f)}): ${f.label}${f.help ? ' — ' + f.help : ''}`));
    F.push(`- \`body\` (string, Markdown): ${C.BODY_LABEL[type]}. ${GUIDE[type] || ''}`, '');
    F.push('Return ONLY one valid JSON object with these keys (escape line breaks in strings as \\n). No text before or after.');
    return renderTemplate(itemTemplateIds(type), DEFAULT_ITEM_TEMPLATE, {
      task: hasCurrent ? `Improve this existing ${one} of AI Center following the request.` : `Create a new ${one} for AI Center.`,
      mode: hasCurrent ? 'improve' : 'create',
      type: one,
      type_help: T.help,
      best_practices: bpList(type),
      request,
      reference,
      team_rules: teamRules(),
      output_format: F.join('\n')
    });
  }
  /** Validates the AI answer against the type fields; returns a patch for the draft. */
  function itemPatch(type, data, extra) {
    const exists = (t, id) => !!S.get(t, id) || !!(extra && extra[t] && extra[t].has(id));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The answer is not a JSON object');
    if (!String(data.name || '').trim()) throw new Error('The answer has no "name"');
    const patch = { name: String(data.name).trim(), description: String(data.description || '').trim() };
    C.FIELDS[type].forEach((f) => {
      if (SKIP.has(f.key) || f.key === 'name' || f.key === 'description' || !(f.key in data)) return;
      let v = data[f.key];
      if (['tags', 'list', 'refs', 'multi'].includes(f.kind)) {
        v = (Array.isArray(v) ? v : [v]).filter((x) => x !== null && x !== undefined && x !== '').map(String);
        if (f.kind === 'refs') v = v.filter((id) => exists(f.ref, id));
        if (f.kind === 'multi') v = v.filter((x) => f.options.some((o) => o.value === x));
      } else if (f.kind === 'ref') v = v && exists(f.ref, String(v)) ? String(v) : '';
      else if (f.kind === 'select') { if (!f.options.some((o) => o.value === v)) return; }
      else if (f.kind === 'bool') v = v === true || v === 'true';
      else if (f.kind === 'kv') { if (!v || typeof v !== 'object' || Array.isArray(v)) return; v = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)])); }
      else v = v === null || v === undefined ? '' : String(v);
      patch[f.key] = v;
    });
    if (typeof data.body === 'string') patch.body = data.body.replace(/\r\n?/g, '\n').trim() + '\n';
    return patch;
  }
  /** Opens the dialog for an item draft; onPatch(patch) receives the validated fields. */
  function generateItem(type, draft, onPatch) {
    const T = C.TYPES[type];
    const hasCurrent = draft && (draft.name || '').trim();
    return aiDialog({
      title: (hasCurrent ? 'Improve ' : 'Generate ') + T.singular.toLowerCase() + ' with AI',
      intro: hasCurrent ? 'The AI rewrites this ' + T.singular.toLowerCase() + ' following your request. You review the result in the editor before saving.' : 'Describe it and the AI fills in the name, description, fields and content. You review everything before saving.',
      label: hasCurrent ? 'What should change?' : 'What do you need?',
      placeholder: {
        prompt: 'e.g. A prompt that turns a support ticket into a bug report with steps to reproduce, expected vs actual behavior and severity.',
        agent: 'e.g. A data analyst agent that answers questions about our sales data, explains its reasoning and always shows the query it used.',
        skill: 'e.g. How we write database migrations: naming, reversibility, data backfills and the review checklist.',
        instruction: 'e.g. Rules for writing Python: type hints, ruff formatting, pytest conventions and error handling.',
        knowledge: 'e.g. Our release process: environments, branching, approvals and rollback.',
        mcp: 'e.g. The PostgreSQL MCP server, read-only, for querying the analytics database.',
        hook: 'e.g. Before any shell command, block git push --force to main and explain the safe alternative.'
      }[type] || '',
      build: (request) => itemPrompt(type, request, hasCurrent ? draft : null),
      apply: (text) => {
        let patch;
        try { patch = itemPatch(type, C.parseLooseJson(text)); } catch (e) { return 'Could not use the answer: ' + e.message; }
        onPatch(patch);
        toast('✨ Generated: review it and save', 'ok', 3500);
        return undefined;
      }
    });
  }

  AIC.ai = { bpList, ENGINES, engineConfig, enginePanel, callEngine, aiDialog, generateItem, itemPrompt, itemPatch, workflowPrompt, workflowProposal, reviewWorkflow, editWorkflow, promptPreview, GENERATOR_TAG };
})();
