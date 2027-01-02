/* AI Center · views-runner.js — E2E workflow execution and history */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, icon, btn, toast, modal, copy, md, download, confirmDialog, timeAgo } = AIC;
  const C = AIC.core;
  const S = AIC.store;
  const V = (AIC.views = AIC.views || {});
  const go = (x) => AIC.app.go(x);

  const PROVIDERS = [
    { value: 'manual', label: '✋ Manual (copy and paste)', desc: 'Works with Copilot M365, Copilot Chat, ChatGPT, Claude… You copy each step\'s prompt, paste the answer and the flow continues.' },
    { value: 'copilot-cli', label: '🐙 GitHub Copilot CLI', desc: 'Your Copilot plan, no API billing. Runs each step with your logged-in Copilot CLI on this machine. Needs node cli/aic.mjs serve.' },
    { value: 'claude-cli', label: '✳️ Claude Code', desc: 'Your Claude Pro/Max/Ultra plan, no API billing. Runs each step with your logged-in Claude Code. Needs node cli/aic.mjs serve.' },
    { value: 'codex-cli', label: '⬛ Codex CLI (ChatGPT)', desc: 'Your ChatGPT plan, no API billing. Runs each step with Codex signed in with ChatGPT. Needs node cli/aic.mjs serve.' },
    { value: 'simulate', label: '🧪 Simulation', desc: 'Walks the flow with sample outputs to validate the design without spending tokens.' },
    { value: 'anthropic', label: '🟣 Anthropic API', desc: 'Calls Claude directly from the browser with your key.' },
    { value: 'openai', label: '🟢 OpenAI-compatible', desc: 'OpenAI API, Ollama, LM Studio, vLLM… (base URL + key; local models are free).' },
    { value: 'azure', label: '🔷 Azure OpenAI', desc: 'Endpoint + deployment of your Azure OpenAI resource.' }
  ];

  const READ_ONLY_NOTE = '\n\n---\nThis run is read-only: you cannot write files or run commands, so do not try. The input files and the previous results are already included above; their names are not paths on this disk. Put the complete deliverable, with every requested file in its own block, in your final answer.';
  const AGENTIC_NOTE = '\n\n---\nYou are working inside the current repository and can use your tools (read/edit files, run commands). When you finish this step, answer with the complete step deliverable in Markdown.';
  /** Agent CLIs run through the local bridge (node cli/aic.mjs serve) with the user's own subscription login. */
  const AGENT_ENGINES = {
    'copilot-cli': { cli: 'copilot', name: 'Copilot CLI', install: 'npm install -g @github/copilot', login: 'copilot, then /login' },
    'claude-cli': { cli: 'claude', name: 'Claude Code', install: 'npm install -g @anthropic-ai/claude-code', login: 'claude, then /login with your Pro, Max or Ultra plan' },
    'codex-cli': { cli: 'codex', name: 'Codex CLI', install: 'npm install -g @openai/codex', login: 'codex login, then «Sign in with ChatGPT»' }
  };
  V.AGENT_ENGINES = AGENT_ENGINES;
  async function bridgeInfo() {
    try { const r = await fetch('/api/bridge', { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  }
  /** Status callout for an agent engine (is the bridge up, is the CLI installed). */
  function bridgeStatus(provider) {
    const E = AGENT_ENGINES[provider];
    const st = h('div', { class: 'callout small' }, h('span', { class: 'spinner' }), h('div', null, 'Checking ', E.name, '…'));
    bridgeInfo().then((b) => {
      st.innerHTML = '';
      const v = b && (b.clis ? b.clis[E.cli] : E.cli === 'copilot' ? b.copilot : null);
      if (v) { st.className = 'callout ok small'; st.append('✅', h('div', null, h('b', null, v), ' · working folder ', h('code', null, b.cwd), b.usesApiKeys ? ' · ⚠ API keys passed through (may be billed)' : ' · subscription login')); }
      else if (b) { st.className = 'callout err small'; st.append('⛔', h('div', null, E.name, ' was not found. Install it with ', h('code', null, E.install), ', sign in (', h('code', null, E.login), ') and restart ', h('code', null, 'serve'), '.')); }
      else { st.className = 'callout err small'; st.append('⛔', h('div', null, 'Bridge not available. Open the app with ', h('code', null, 'node cli/aic.mjs serve --cwd <your repo>'), ' and use the URL it prints.')); }
    });
    return st;
  }
  V.bridgeStatus = bridgeStatus;
  /**
   * Folder browser served by the bridge (the browser's own picker cannot return a real disk path).
   * Resolves with the chosen absolute path, or null if cancelled.
   */
  function pickServerFolder(start) {
    return new Promise((resolve) => {
      let current = null, hidden = false, result = null;
      const pathEl = h('code', { style: { wordBreak: 'break-all' } }, '…');
      const badge = h('span', { class: 'small muted' });
      const list = h('div', { style: { maxHeight: '320px', overflow: 'auto', border: '1px solid var(--border)', borderRadius: '8px', marginTop: '8px' } });
      const err = h('div', { class: 'small', style: { color: 'var(--danger, #c33)', marginTop: '6px' } });
      const item = (label, target, title) => h('div', {
        class: 'small', title: title || target, style: { padding: '6px 10px', cursor: 'pointer', borderBottom: '1px solid var(--border)' },
        onmouseenter: (e) => { e.currentTarget.style.background = 'var(--hover, rgba(127,127,127,.12))'; },
        onmouseleave: (e) => { e.currentTarget.style.background = ''; },
        onclick: () => load(target)
      }, label);
      async function load(p) {
        err.textContent = '';
        let d;
        try {
          const r = await fetch('/api/dirs?' + new URLSearchParams({ path: p || '.', hidden: hidden ? '1' : '0' }), { cache: 'no-store' });
          d = await r.json();
          if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
        } catch (e) {
          if (!current && p && p !== '.') return load('.'); // stale saved path: start from serve --cwd
          err.textContent = current ? e.message : 'Bridge not available: start the app with `node cli/aic.mjs serve`.';
          return;
        }
        current = d;
        pathEl.textContent = d.path;
        badge.textContent = d.isRepo ? ' · git repository' : '';
        list.innerHTML = '';
        if (d.parent) list.append(item('⬆️ ..', d.parent));
        d.dirs.forEach((n) => list.append(item('📁 ' + n, d.path.replace(/[\\/]+$/, '') + (d.path.includes('\\') ? '\\' : '/') + n)));
        if (!d.dirs.length) list.append(h('div', { class: 'small muted', style: { padding: '6px 10px' } }, 'No subfolders'));
      }
      const m = AIC.modal({
        title: 'Working folder', titleIcon: '📂',
        body: [
          h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'The agent runs in this folder for every step of this run.'),
          h('div', null, pathEl, badge),
          h('div', { class: 'row', style: { gap: '6px', marginTop: '8px' } },
            btn('Home', () => current && load(current.home), { cls: 'sm ghost' }),
            btn('serve --cwd', () => load(current ? current.defCwd : '.'), { cls: 'sm ghost' }),
            h('label', { class: 'check small' }, h('input', { type: 'checkbox', onchange: (e) => { hidden = e.target.checked; if (current) load(current.path); } }), 'Show hidden')),
          list, err
        ],
        foot: (close) => [btn('Cancel', () => close(), { cls: 'ghost' }), btn('Use this folder', () => { if (current) { result = current.path; close(); } }, { cls: 'primary' })],
        onClose: () => resolve(result)
      });
      void m;
      load(start || '.');
    });
  }
  V.pickServerFolder = pickServerFolder;
  /**
   * Calls a model. Agent CLIs stream NDJSON progress from the bridge: each {type:'log', kind, text}
   * goes to onEvent while the agent works, then {type:'done', output} or {type:'error', error}.
   */
  /** Attachments as sent to the local bridge (the bridge writes them to a temp folder the agent can read). */
  const wireAttachments = (composed) => (composed.attachments || []).filter((a) => a.data).map((a) => ({ path: a.path, mime: a.mime, data: a.data }));
  async function callLLM(cfg, composed, signal, onEvent) {
    const p = cfg.provider;
    if (AGENT_ENGINES[p]) {
      const E = AGENT_ENGINES[p];
      const r = await fetch('/api/agent', {
        method: 'POST', signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cli: E.cli, title: composed.title, system: composed.system, prompt: composed.user + (cfg.allowAllTools ? AGENTIC_NOTE : cfg.isolated ? '' : READ_ONLY_NOTE), cwd: cfg.cwd || undefined, model: cfg.model || undefined, allowAllTools: !!cfg.allowAllTools, isolated: !!cfg.isolated, project: S.project ? S.project.id : undefined, hooks: composed.hooks || [], attachments: wireAttachments(composed), stream: true })
      }).catch((e) => { if (e.name === 'AbortError') throw e; throw new Error(E.name + ' bridge not reachable: start the app with `node cli/aic.mjs serve`'); });
      if (!r.ok || !String(r.headers.get('content-type') || '').includes('ndjson')) {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
        return d.output; // older bridge without streaming
      }
      const reader = r.body.getReader(); const dec = new TextDecoder();
      let buf = ''; let end = null;
      const handle = (line) => {
        if (!line.trim()) return;
        let ev; try { ev = JSON.parse(line); } catch (e) { return; }
        if (ev.type === 'done' || ev.type === 'error') end = ev;
        else if (onEvent) { try { onEvent(ev); } catch (e) { /* UI gone */ } }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (value) { buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); } }
        if (done) { handle(buf); break; }
      }
      if (!end) throw new Error(E.name + ': the bridge closed the connection without an answer');
      if (end.type === 'error') throw new Error(end.error);
      return end.output;
    }
    if (p === 'anthropic') {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.model || 'claude-sonnet-5-5', max_tokens: 8000, system: composed.system, messages: [{ role: 'user', content: C.anthropicContent(composed) }] })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((d.error && d.error.message) || 'HTTP ' + r.status);
      return (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    }
    if (p === 'openai' || p === 'azure') {
      const url = p === 'azure'
        ? `${String(cfg.baseUrl).replace(/\/$/, '')}/openai/deployments/${encodeURIComponent(cfg.model)}/chat/completions?api-version=${cfg.apiVersion || '2024-10-21'}`
        : `${String(cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`;
      const headers = { 'content-type': 'application/json' };
      if (p === 'azure') headers['api-key'] = cfg.apiKey; else if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
      const body = { messages: [{ role: 'system', content: composed.system }, { role: 'user', content: C.openaiContent(composed) }] };
      if (p !== 'azure') body.model = cfg.model || 'gpt-4.1';
      const r = await fetch(url, { method: 'POST', signal, headers, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((d.error && (d.error.message || d.error)) || 'HTTP ' + r.status);
      return d.choices && d.choices[0] && d.choices[0].message ? d.choices[0].message.content : '';
    }
    throw new Error('Unsupported provider: ' + p);
  }
  V.callLLM = callLLM;

  /* ---------- Model picker ---------- */
  const OTHER = '\u0000other';
  /** Dropdown of models with an «Other…» entry for any id. groups: [{ label, models }] · opts: { empty, placeholder, onChange } */
  function modelSelect(value, groups, opts) {
    let current = value || '';
    const box = h('div', { class: 'col', style: { gap: '6px', flex: '1' } });
    const draw = (typing) => {
      const listed = groups.some((g) => g.models.includes(current));
      const own = current && !listed && !typing;
      const sel = h('select', { onchange: (e) => {
        if (e.target.value === OTHER) { draw(true); return; }
        current = e.target.value; opts.onChange(current); draw();
      } },
      h('option', { value: '', selected: !current && !typing }, opts.empty || 'Default model'),
      own ? h('option', { value: current, selected: true }, current) : null,
      ...groups.filter((g) => g.models.length).map((g) => { const el = h('optgroup', null, ...g.models.map((m) => h('option', { value: m, selected: !typing && m === current }, m))); el.label = g.label; return el; }),
      h('option', { value: OTHER, selected: !!typing }, 'Other…'));
      box.innerHTML = '';
      box.append(sel);
      if (typing) {
        const inp = h('input', { type: 'text', value: current, placeholder: opts.placeholder || 'Exact model id', oninput: (e) => { current = e.target.value.trim(); opts.onChange(current); } });
        box.append(inp);
        setTimeout(() => inp.focus(), 0);
      }
    };
    draw();
    return box;
  }
  V.modelSelect = modelSelect;
  const ENGINE_LABELS = { claude: 'Claude Code', copilot: 'Copilot CLI', codex: 'Codex CLI', anthropic: 'Anthropic API', openai: 'OpenAI-compatible', azure: 'Azure OpenAI (deployments)' };
  V.ENGINE_LABELS = ENGINE_LABELS;
  const FETCHED = new Map(); // engine + URL → model ids read from the provider in this session
  const fetchKey = (cfg) => cfg.provider + '|' + (cfg.provider === 'openai' ? String(cfg.baseUrl || '') : '');
  const canList = (p) => p === 'anthropic' || p === 'openai';
  async function fetchModels(cfg) {
    const anthropic = cfg.provider === 'anthropic';
    const url = anthropic ? 'https://api.anthropic.com/v1/models?limit=1000' : `${String(cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')}/models`;
    const headers = anthropic ? { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } : cfg.apiKey ? { Authorization: 'Bearer ' + cfg.apiKey } : {};
    const key = fetchKey(cfg);
    const r = await fetch(url, { headers });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((d.error && (d.error.message || d.error)) || 'HTTP ' + r.status);
    const ids = C.uniq((d.data || []).map((m) => m.id).filter(Boolean));
    if (!ids.length) throw new Error('the provider returned no models');
    FETCHED.set(key, ids);
    return ids;
  }
  /** Models known for the engine in cfg: read from the provider, or the workspace list. */
  const knownModels = (cfg) => FETCHED.get(fetchKey(cfg)) || C.modelList(S.lib, cfg.provider);
  V.knownModels = knownModels;
  /** Changes the engine and remembers the model picked for each one («opus» means nothing to Codex). */
  V.switchProvider = (cfg, provider) => {
    if (cfg.provider === provider) return;
    cfg.models = Object.assign({}, cfg.models, { [cfg.provider]: cfg.model || '' });
    cfg.provider = provider;
    cfg.model = cfg.models[provider] || '';
  };
  /** Model field of an engine panel; mutates cfg.model. */
  V.engineModelField = (cfg, opts) => {
    const p = cfg.provider;
    const slot = h('div', { class: 'row', style: { gap: '6px', alignItems: 'flex-start', flexWrap: 'nowrap' } });
    const note = h('div', { class: 'help' });
    const say = () => {
      note.textContent = FETCHED.has(fetchKey(cfg)) ? `${knownModels(cfg).length} models read from the provider.`
        : canList(p) ? 'Load the list to see the models your account or server offers.'
        : knownModels(cfg).length ? 'Edit this list in Settings → AI models.' : 'No models listed yet: add yours in Settings → AI models, or choose «Other…».';
    };
    const load = async (quiet) => {
      note.textContent = 'Loading models…';
      try { await fetchModels(cfg); draw(); }
      catch (e) { note.textContent = (quiet ? 'Could not load the list' : '⚠ Could not load the list: ' + e.message) + '. You can still choose «Other…».'; }
    };
    const draw = () => {
      slot.innerHTML = '';
      slot.append(modelSelect(cfg.model, [{ label: ENGINE_LABELS[C.engineKey(p)] || p, models: knownModels(cfg) }], {
        empty: p === 'azure' ? '— Choose a deployment —' : p === 'anthropic' ? 'Default (claude-sonnet-5-5)' : p === 'openai' ? 'Default (gpt-4.1)' : 'Default model of your plan',
        onChange: (v) => { cfg.model = v; }
      }));
      if (canList(p)) slot.append(btn('Load list', () => load(false), { cls: 'sm', icon: 'refresh', title: 'Read the available models from the provider' }));
      say();
    };
    draw();
    if (canList(p) && !FETCHED.has(fetchKey(cfg)) && (cfg.apiKey || (p === 'openai' && cfg.baseUrl))) load(true);
    return h('div', { class: 'field', style: (opts && opts.style) || {} }, h('div', { class: 'lbl' }, p === 'azure' ? 'Deployment' : 'Model'), slot, note);
  };
  /** Preferred model of an agent, prompt or step: any engine, so the lists of all of them are offered. */
  V.preferredModel = (value, onChange, empty) => modelSelect(value,
    Object.keys(ENGINE_LABELS).map((k) => ({ label: ENGINE_LABELS[k], models: C.modelList(S.lib, k) })),
    { empty: empty || '— No preference —', placeholder: 'e.g. Claude Opus 5.6 or an exact id', onChange });

  /* ======================================================== *
   * Background run sessions
   * A started run keeps living (with its DOM) when you navigate away,
   * so you can come back to #/run/<id> and pick it up where it is.
   * ======================================================== */
  const SESSIONS = new Map(); // wfId → { wfId, name, icon, page, state, startedAt }
  const activeRuns = () => Array.from(SESSIONS.values());
  V.activeRuns = activeRuns;
  V.clearRuns = () => SESSIONS.clear();
  V.runningCount = () => activeRuns().filter((x) => x.state === 'running' || x.state === 'waiting').length;
  const sessionChanged = () => { try { AIC.app.renderNav(); } catch (e) { /* shell not ready */ } };

  /* ======================================================== *
   * Runner
   * ======================================================== */
  V.runner = function (root, wfId) {
    const existing = SESSIONS.get(wfId);
    if (existing) { root.append(existing.page); return; }
    const wf = S.get('workflow', wfId);
    const page = h('div', { class: 'page' });
    root.append(page);
    let sess = null;
    if (!wf) { page.append(h('div', { class: 'card empty' }, h('div', { class: 'e-ico' }, '🔎'), 'Workflow not found.', h('div', { style: { marginTop: '10px' } }, btn('View workflows', () => go('#/library/workflow'))))); return; }
    const cfg = Object.assign({ provider: 'manual', model: '', baseUrl: '', apiKey: '', apiVersion: '2024-10-21', remember: false, cwd: '', allowAllTools: false }, S.prefs.llm);
    const inputs = {};
    let autoApprove = false;
    let workspace = null; // picked folder for step context files: [{path, file}]
    let ctrl = null;
    let running = false;

    const head = h('div', { class: 'page-head' },
      h('div', null, h('h1', null, '▶ Run · ', wf.icon || '🔀', ' ', wf.name), h('p', null, wf.description)),
      h('div', { class: 'actions' }, btn(S.project ? 'View workflow' : 'Edit workflow', () => go('#/workflow/' + encodeURIComponent(wf.id)), { icon: 'edit' })));
    page.append(head);
    const issues = C.validateWorkflow(S.lib, wf).filter((i) => i.level === 'error');
    if (issues.length) page.append(h('div', { class: 'callout err', style: { marginBottom: '14px' } }, '⛔', h('div', null, h('b', null, 'The workflow has errors: '), issues.map((i) => i.msg).join(' · '))));

    const body = h('div');
    page.append(body);
    setup();

    function fileInput(i) {
      const info = h('div', { class: 'small muted', style: { marginTop: '6px' } }, inputs[i.name] ? C.inputText(inputs[i.name]) : (i.description || 'Nothing selected'));
      const pick = async (folder) => {
        const entries = await AIC.pickLocal({ folder });
        if (!entries.length) return;
        const res = await AIC.readLocalFiles(entries, [folder ? (i.pattern || '**') : '**'], { binary: true });
        if (!res.files.length && !res.attachments.length) {
          toast(res.skipped.length ? `Too large to attach: ${res.skipped.join(', ')} (max ${C.fmtBytes(C.ATTACH_LIMITS.maxFileBytes)} per file, ${C.fmtBytes(C.ATTACH_LIMITS.maxTotalBytes)} in total)` : 'No files found' + (i.pattern ? ' matching ' + i.pattern : ''), 'err', 6000);
          return;
        }
        inputs[i.name] = C.fileValue(res.files, res, res.attachments);
        const notes = [res.omitted ? `${res.omitted} omitted by limits` : '', res.skipped.length ? `too large, not attached: ${res.skipped.join(', ')}` : '',
          res.attachments.length && cfg.provider === 'manual' ? 'manual engine: attach the binary files to your AI chat yourself' : ''].filter(Boolean);
        info.textContent = '📎 ' + C.inputText(inputs[i.name]) + (notes.length ? ' · ' + notes.join(' · ') : '');
      };
      return h('div', null, h('div', { class: 'row wrap' },
        i.type === 'folder' ? btn('Choose folder', () => pick(true), { cls: 'sm', icon: 'folder' }) : btn('Choose file(s)', () => pick(false), { cls: 'sm', icon: 'file' }),
        i.pattern ? h('span', { class: 'chip mono' }, i.pattern) : null,
        btn('Clear', () => { delete inputs[i.name]; info.textContent = 'Nothing selected'; }, { cls: 'sm ghost' })), info);
    }
    function workspaceCard() {
      const pats = C.uniq(wf.nodes.flatMap((n) => C.arr(n.contextFiles)));
      const info = h('div', { class: 'small muted', style: { marginTop: '6px' } }, workspace ? `📂 ${workspace.length} files loaded` : 'Not selected: steps will be told to read these paths themselves (fine for agents with tools).');
      return h('div', { class: 'field', style: { borderTop: '1px solid var(--border)', paddingTop: '12px' } },
        h('div', { class: 'lbl' }, '📂 Context files folder'),
        h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'Some steps read files as context: ', ...pats.map((p) => h('code', { style: { marginRight: '4px' } }, p)), '. Choose the folder they are relative to (usually your repository).'),
        h('div', { class: 'row' }, btn('Choose folder', async () => {
          const entries = await AIC.pickLocal({ folder: true });
          if (!entries.length) return;
          workspace = entries.filter((e) => !C.isIgnoredPath(e.path));
          info.textContent = `📂 ${workspace.length} files loaded`;
        }, { cls: 'sm', icon: 'folder' }), btn('Clear', () => { workspace = null; info.textContent = 'Not selected'; }, { cls: 'sm ghost' })), info);
    }

    function setup() {
      if (sess) { SESSIONS.delete(wfId); sess = null; sessionChanged(); }
      body.innerHTML = '';
      const left = h('div', { class: 'card card-pad' });
      left.append(h('h3', { style: { marginTop: 0 } }, '📥 Inputs'));
      if (!wf.inputs.length) left.append(h('div', { class: 'muted small' }, 'This workflow needs no inputs.'));
      wf.inputs.forEach((i) => left.append(h('div', { class: 'field' }, h('div', { class: 'lbl' }, i.label || i.name, i.required ? h('span', { class: 'req' }, '*') : null, h('span', { class: 'muted mono', style: { fontWeight: 400 } }, '{{' + i.name + '}}')),
        i.type === 'file' || i.type === 'folder' ? fileInput(i)
          : h('textarea', { rows: 3, placeholder: i.description || '', value: typeof inputs[i.name] === 'string' ? inputs[i.name] : '', oninput: (e) => { inputs[i.name] = e.target.value; } }))));
      if (wf.nodes.some((n) => C.arr(n.contextFiles).length)) left.append(workspaceCard());

      const right = h('div', { class: 'card card-pad' });
      right.append(h('h3', { style: { marginTop: 0 } }, '⚙ Execution engine'));
      const provBox = h('div', { class: 'col' });
      const cfgBox = h('div', { style: { marginTop: '12px' } });
      const drawCfg = () => {
        cfgBox.innerHTML = '';
        const p = cfg.provider;
        if (p === 'anthropic' || p === 'openai' || p === 'azure') {
          if (p !== 'anthropic') cfgBox.append(h('div', { class: 'field' }, h('div', { class: 'lbl' }, p === 'azure' ? 'Endpoint' : 'Base URL'),
            h('input', { type: 'url', value: cfg.baseUrl, placeholder: p === 'azure' ? 'https://mi-recurso.openai.azure.com' : 'https://api.openai.com/v1 · http://localhost:11434/v1 (Ollama)', oninput: (e) => { cfg.baseUrl = e.target.value; } })));
          cfgBox.append(V.engineModelField(cfg));
          cfgBox.append(h('div', { class: 'field' }, h('div', { class: 'lbl' }, 'API key'),
            h('input', { type: 'password', value: cfg.apiKey, autocomplete: 'off', placeholder: 'Stays in this browser', oninput: (e) => { cfg.apiKey = e.target.value; } }),
            h('label', { class: 'check small', style: { marginTop: '6px' } }, h('input', { type: 'checkbox', checked: cfg.remember, onchange: (e) => { cfg.remember = e.target.checked; } }), 'Remember the key in this browser (never stored in files)')));
          cfgBox.append(h('div', { class: 'callout small' }, '🔐', h('div', null, 'The call goes straight from your browser to the provider. If the provider blocks CORS, use the CLI: ', h('code', null, `node cli/aic.mjs run ${wf.id}`), '.')));
        }
        if (AGENT_ENGINES[p]) {
          const E = AGENT_ENGINES[p];
          cfgBox.append(bridgeStatus(p));
          const cwdInput = h('input', { type: 'text', value: cfg.cwd, placeholder: 'Default: the --cwd of serve (relative paths resolve from it)', style: { flex: '1' }, oninput: (e) => { cfg.cwd = e.target.value; } });
          cfgBox.append(h('div', { class: 'field', style: { marginTop: '10px' } }, h('div', { class: 'lbl' }, 'Working folder'),
            h('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } }, cwdInput,
              btn('Browse…', async () => {
                const picked = await pickServerFolder(cfg.cwd);
                if (picked) { cfg.cwd = picked; cwdInput.value = picked; }
              }, { cls: 'sm', icon: 'folder', title: 'Choose the folder this run works in' }))));
          cfgBox.append(V.engineModelField(cfg));
          cfgBox.append(h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: cfg.allowAllTools, onchange: (e) => { cfg.allowAllTools = e.target.checked; } }),
            `Let ${E.name} edit files and run commands in the working folder`));
        }
        if (p !== 'manual' && p !== 'simulate') cfgBox.append(h('label', { class: 'check', style: { marginTop: '10px' }, title: 'Off: a step uses its own model, then the one of its prompt or agent, and this one when none applies' },
          h('input', { type: 'checkbox', checked: !!cfg.forceModel, onchange: (e) => { cfg.forceModel = e.target.checked; } }), 'Use this model in every step (ignore the preferred models of steps, prompts and agents)'));
        if (p !== 'manual') cfgBox.append(h('label', { class: 'check', style: { marginTop: '10px' } }, h('input', { type: 'checkbox', checked: autoApprove, onchange: (e) => { autoApprove = e.target.checked; } }), 'Approve human reviews automatically'));
      };
      PROVIDERS.forEach((p) => provBox.append(h('label', { class: 'card target-card' + (cfg.provider === p.value ? ' on' : ''), style: { padding: '10px 12px' }, onclick: () => { V.switchProvider(cfg, p.value); Array.from(provBox.children).forEach((c, i) => c.classList.toggle('on', PROVIDERS[i].value === p.value)); drawCfg(); } },
        h('div', null, h('div', { style: { fontWeight: 650 } }, p.label), h('div', { class: 'muted small' }, p.desc)))));
      right.append(provBox, cfgBox);
      drawCfg();

      const order = C.linearize(wf);
      const plan = h('div', { class: 'card card-pad' }, h('h3', { style: { marginTop: 0 } }, '🗺 Plan'), ...order.map((n, i) => h('div', { class: 'row small', style: { marginBottom: '4px' } }, h('span', { class: 'tl-dot', style: { width: '20px', height: '20px', fontSize: '10px' } }, i + 1), h('span', null, (C.NODE_TYPES[n.type] || {}).icon, ' ', n.title || C.nodeLabel(S.lib, n)))));
      body.append(h('div', { class: 'grid', style: { gridTemplateColumns: '1.1fr 1fr', alignItems: 'start' } }, h('div', { class: 'col', style: { gap: '14px' } }, left, plan), right));
      body.append(h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '16px' } }, btn('Start run', () => start(), { cls: 'primary', icon: 'play' })));
    }

    async function start() {
      const missing = wf.inputs.filter((i) => i.required && (!inputs[i.name] || (typeof inputs[i.name] === 'string' && !inputs[i.name].trim())));
      if (missing.length) { toast('Missing inputs: ' + missing.map((m) => m.label || m.name).join(', '), 'err'); return; }
      if (['anthropic', 'openai', 'azure'].includes(cfg.provider) && !cfg.apiKey && cfg.provider !== 'openai') { toast('Enter the API key', 'err'); return; }
      Object.assign(S.prefs.llm, cfg); S.savePrefs();
      running = true;
      ctrl = new AbortController();
      sess = { wfId, name: wf.name, icon: wf.icon || '🔀', page, state: 'running', startedAt: new Date().toISOString() };
      SESSIONS.set(wfId, sess);
      sessionChanged();
      const mySess = sess;
      const setState = (st) => { if (SESSIONS.get(wfId) !== mySess) return; mySess.state = st; sessionChanged(); };
      body.innerHTML = '';
      const timeline = h('div', { class: 'card timeline' });
      const main = h('div', { class: 'col', style: { gap: '14px' } });
      const status = h('div', { class: 'row' }, h('span', { class: 'spinner' }), h('b', null, 'Running…'), h('div', { class: 'grow' }), btn('Stop', () => { ctrl.abort(); if (pending) pending.reject(Object.assign(new Error('Run stopped'), { name: 'AbortError' })); }, { cls: 'sm danger', icon: 'stop' }));
      body.append(h('div', { class: 'runner' }, timeline, h('div', { class: 'col', style: { gap: '14px' } }, h('div', { class: 'card card-pad' }, status), main)));
      const order = C.linearize(wf);
      let pending = null;
      let viewing = null;
      let liveRun = null;
      const drawTimeline = () => {
        timeline.innerHTML = '';
        timeline.append(h('div', { class: 'small muted', style: { padding: '6px 10px' } }, 'Progress'));
        const doneIds = new Set((liveRun ? liveRun.steps : []).map((s) => s.nodeId));
        (liveRun ? liveRun.steps : []).forEach((s, i) => timeline.append(h('div', { class: 'tl-step ' + s.status + (viewing === i ? ' cur' : ''), onclick: () => { viewing = i; drawTimeline(); showStep(s); } },
          h('span', { class: 'tl-dot' }, s.status === 'done' ? '✓' : s.status === 'error' ? '!' : i + 1),
          h('div', { class: 'grow' }, h('div', { style: { fontWeight: 600, fontSize: '13px' } }, s.title, s.attempt > 1 ? ` (×${s.attempt})` : ''), h('div', { class: 'muted small' }, (C.NODE_TYPES[s.type] || {}).label, s.decision ? ' · ' + s.decision : '', s.durationMs != null ? ' · ⏱ ' + C.fmtDuration(s.durationMs) : '')))));
        order.filter((n) => !doneIds.has(n.id)).forEach((n) => timeline.append(h('div', { class: 'tl-step skipped' }, h('span', { class: 'tl-dot' }, '·'), h('div', { class: 'grow muted', style: { fontSize: '13px' } }, n.title || C.nodeLabel(S.lib, n)))));
      };
      const showStep = (s) => {
        main.innerHTML = '';
        main.append(h('div', { class: 'card card-pad' }, h('div', { class: 'row', style: { marginBottom: '10px' } }, h('h3', { style: { margin: 0 } }, s.title), h('div', { class: 'grow' }), h('span', { class: 'chip' }, s.status), s.model ? h('span', { class: 'chip mono' }, s.model) : null, btn('Back to current step', () => { viewing = null; drawTimeline(); if (currentPanel) { main.innerHTML = ''; main.append(currentPanel); } }, { cls: 'sm ghost' })),
          s.durationMs != null ? h('div', { class: 'muted small', style: { marginBottom: '8px' } }, '⏱ ', C.fmtDuration(s.durationMs)) : null,
          stepLog(liveRun, s),
          s.prompt ? promptBox(s.prompt) : null,
          s.files && s.files.length ? h('div', { style: { marginTop: '12px' } }, h('div', { class: 'lbl small muted' }, '📄 Files'), filesList(s.files)) : null,
          s.output ? h('div', { style: { marginTop: '12px' } }, h('div', { class: 'lbl small muted' }, 'Output'), h('div', { class: 'md card card-pad', html: md(s.output) })) : null));
      };
      let currentPanel = null;
      const setPanel = (el) => { currentPanel = el; if (viewing === null) { main.innerHTML = ''; main.append(el); } };
      const waitUser = () => {
        setState('waiting');
        if (!page.isConnected) toast(`${wf.icon || '🔀'} ${wf.name}: waiting for your input in Runs`, '', 5000);
        return new Promise((resolve, reject) => { pending = { resolve, reject }; }).finally(() => { pending = null; setState('running'); });
      };

      // Saves the run (with its activity log) to the browser history while it is going, so a closed tab keeps the log
      let lastSave = 0;
      const checkpoint = (run) => { if (Date.now() - lastSave < 2000) return; lastSave = Date.now(); S.idb.putRun(JSON.parse(JSON.stringify(run))); };
      const hooks = {
        readFiles: workspace ? (patterns) => AIC.readLocalFiles(workspace, patterns) : undefined,
        signal: ctrl.signal,
        onEvent: (type, d, run) => {
          liveRun = run;
          if (S.project) run.settings = { project: S.project.id };
          if (type === 'step:start' || type === 'step:done' || type === 'step:error') { drawTimeline(); checkpoint(run); }
          if (type === 'warn') toast(d.message);
        },
        llm: async (composed, info) => {
          if (cfg.provider === 'simulate') {
            await new Promise((r) => setTimeout(r, 450));
            // Each new visit takes the next option, so a simulated loop always finds its way out
            if (info.kind === 'condition') return info.options[(info.step.attempt - 1) % info.options.length] + '\n\n(simulation: options are taken in order)';
            const by = composed.agent ? 'the agent `' + composed.agent + '`' : 'the AI';
            const skills = composed.skills.length ? ', applying the skills ' + composed.skills.join(', ') : '';
            const simFiles = (composed.files || []).map((p) => `\n\n\`\`\`\`markdown file=${p}\n# ${p}\n\n(simulated content of this file)\n\`\`\`\``).join('');
            return `**[Simulation] ${composed.title}**\n\nThe step deliverable generated by ${by}${skills} would go here.${simFiles}`;
          }
          if (cfg.provider === 'manual') {
            const out = h('textarea', { class: 'code', rows: 10, placeholder: 'Paste the AI answer here…' });
            const panel = h('div', { class: 'card card-pad' },
              h('div', { class: 'row', style: { marginBottom: '8px' } }, h('span', { style: { fontSize: '20px' } }, info.kind === 'condition' ? '◆' : '⚙'), h('h3', { style: { margin: 0 } }, composed.title), h('div', { class: 'grow' }),
                composed.agent ? h('span', { class: 'chip' }, '🤖 ' + (S.get('agent', composed.agent) || {}).name) : null, composed.model ? h('span', { class: 'chip' }, composed.model) : null),
              h('div', { class: 'steps-guide', style: { marginTop: '8px' } },
                h('div', { class: 'card' }, h('b', null, 'Copy the prompt and paste it into your AI'),
                  h('div', { class: 'row wrap', style: { margin: '8px 0' } },
                    btn('Copy full prompt', () => copy(composed.full, 'Prompt copied: paste it into your AI'), { cls: 'primary sm', icon: 'copy' }),
                    btn('Copilot M365', () => window.open('https://m365.cloud.microsoft/chat', '_blank'), { cls: 'sm', icon: 'export' }),
                    btn('GitHub Copilot', () => window.open('https://github.com/copilot', '_blank'), { cls: 'sm', icon: 'export' })),
                  promptBox(composed)),
                h('div', { class: 'card' }, h('b', null, info.kind === 'condition' ? 'Paste the answer or pick the option directly' : 'Paste the answer'), out,
                  info.kind === 'condition' ? h('div', { class: 'row wrap', style: { marginTop: '8px' } }, ...info.options.map((o) => btn('→ ' + o, () => pending.resolve(o), { cls: 'sm' }))) : null)),
              h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '12px' } },
                btn('Skip step', () => pending.resolve('(step skipped)'), { cls: 'ghost sm' }),
                btn('Complete step and continue', () => { if (!out.value.trim()) { toast('Paste the answer (or click Skip)', 'err'); return; } pending.resolve(out.value); }, { cls: 'primary', icon: 'check' })));
            setPanel(panel);
            setTimeout(() => out.focus(), 30);
            return waitUser();
          }
          const E = AGENT_ENGINES[cfg.provider];
          const picked = C.resolveModel(composed.modelPrefs, cfg.provider, { general: cfg.model, known: knownModels(cfg), force: cfg.forceModel });
          if (picked.model) info.step.model = picked.model;
          const skippedNote = C.skippedModelsText(picked);
          if (skippedNote && info.log) info.log({ kind: 'info', text: skippedNote });
          const clock = h('span', { class: 'muted small mono' });
          const log = E ? h('div', { class: 'agent-log' }, h('div', { class: 'al-line info' }, h('span', { class: 'al-t' }, '0:00'), h('span', null, '·'), h('span', null, 'Starting ' + E.name + '…'))) : null;
          const panel = h('div', { class: 'card card-pad' }, h('div', { class: 'row' }, h('span', { class: 'spinner' }), h('b', null, composed.title), h('span', { class: 'muted small' }, (E ? ' · ' + E.name + ' working…' : ' · calling ' + cfg.provider + '…') + (picked.model ? ' · ' + picked.model : ''), skippedNote ? ' · ' + skippedNote : ''), h('div', { class: 'grow' }), clock),
            log ? h('div', { style: { marginTop: '10px' } }, h('div', { class: 'lbl small muted', style: { marginBottom: '4px' } }, 'Live activity'), log) : null,
            h('div', { style: { marginTop: '10px' } }, promptBox(composed)));
          setPanel(panel);
          const t0 = Date.now(); let last = t0;
          const fmt = (ms) => { const x = Math.floor(ms / 1000); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
          const tick = () => { const idle = Date.now() - last; clock.textContent = '⏱ ' + fmt(Date.now() - t0) + (E && idle > 30000 ? ' · no activity for ' + fmt(idle) : ''); clock.style.color = E && idle > 120000 ? 'var(--warn)' : ''; };
          tick(); const timer = setInterval(tick, 1000);
          const ICO = { tool: '🔧', text: '💬', think: '💭', warn: '⚠', info: '·' };
          const onEvent = (ev) => {
            if (ev.type !== 'log' || !log) return;
            if (info.log) info.log(ev);
            last = Date.now();
            const atEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 8;
            log.append(h('div', { class: 'al-line ' + (ev.kind || 'info') }, h('span', { class: 'al-t' }, fmt(last - t0)), h('span', null, ICO[ev.kind] || '·'), h('span', null, ev.text)));
            while (log.childNodes.length > 500) log.firstChild.remove();
            if (atEnd) log.scrollTop = log.scrollHeight;
          };
          return callLLM(Object.assign({}, cfg, { model: picked.model }), composed, ctrl.signal, onEvent).finally(() => clearInterval(timer));
        },
        exec: async ({ node, step, command, log, run }) => {
          if (cfg.provider === 'simulate') { await new Promise((r) => setTimeout(r, 450)); return { code: 0, output: '(simulation: the check passes)' }; }
          const ICO = { tool: '🔧', info: '·', warn: '⚠' };
          const lines = h('div', { class: 'agent-log' });
          const panel = h('div', { class: 'card card-pad' }, h('div', { class: 'row' }, h('span', { class: 'spinner' }), h('b', null, '✔ ' + step.title), h('span', { class: 'muted small' }, ' · running the check…')),
            h('pre', { class: 'code-view', style: { margin: '10px 0' } }, '$ ' + command), lines);
          let bridgeError = '';
          if (wf.id) {
            setPanel(panel);
            try {
              const r = await fetch('/api/check', { method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: S.project ? S.project.id : undefined, workflow: wf.id, node: node.id, cwd: cfg.cwd || undefined, ...(C.usesCheckDirs(command) ? { files: C.runFiles(run).map(({ path, content }) => ({ path, content })), inputs: C.inputFiles(run.inputs) } : {}) }) });
              const type = r.headers.get('content-type') || '';
              if (r.ok && type.includes('ndjson')) {
                const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = ''; let final = null;
                for (;;) {
                  const { value, done } = await reader.read();
                  if (done) break;
                  buf += dec.decode(value, { stream: true });
                  let i;
                  while ((i = buf.indexOf('\n')) >= 0) {
                    const ev = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
                    if (ev.type === 'log') { log(ev); lines.append(h('div', { class: 'al-line ' + ev.kind }, h('span', null, ICO[ev.kind] || '·'), h('span', null, ev.text))); while (lines.childNodes.length > 300) lines.firstChild.remove(); lines.scrollTop = lines.scrollHeight; }
                    else final = ev;
                  }
                }
                if (final && final.type === 'error') throw new Error(final.error);
                if (final && final.command && final.command.trim() !== command) toast('The check ran the saved command, not your unsaved edit: save the workflow to change it.', 'err', 6000);
                if (final) return { code: final.code, output: final.output, timedOut: final.timedOut };
              } else if (type.includes('json')) bridgeError = (await r.json()).error || ('HTTP ' + r.status);
            } catch (e) {
              if (e.name === 'AbortError') throw e;
              bridgeError = e.message;
            }
          }
          // No bridge (static file, other server) or the workflow is not saved: a person runs the command
          const outBox = h('textarea', { class: 'code', rows: 6, placeholder: 'Optional: paste the output (it goes back to the step that fixes the failure)' });
          const manual = h('div', { class: 'card card-pad', style: { borderColor: 'var(--info)' } },
            h('div', { class: 'row', style: { marginBottom: '8px' } }, h('span', { style: { fontSize: '20px' } }, '✔'), h('h3', { style: { margin: 0 } }, step.title)),
            h('div', { class: 'muted small', style: { marginBottom: '8px' } }, bridgeError ? '⚠ ' + bridgeError + ' — run it yourself and report the result.' : 'Run this command in your repository and report the result (start the app with «node cli/aic.mjs serve» to run checks automatically).'),
            h('div', { class: 'prompt-box' }, h('pre', { class: 'code-view' }, command), h('button', { class: 'btn sm copy', onclick: () => copy(command, 'Command copied') }, 'Copy')),
            h('div', { class: 'field', style: { marginTop: '10px' } }, h('div', { class: 'lbl' }, 'Output'), outBox),
            h('div', { class: 'row', style: { justifyContent: 'flex-end' } },
              btn('❌ It failed', () => pending.resolve({ code: 1, output: outBox.value })),
              btn('✅ It passed', () => pending.resolve({ code: 0, output: outBox.value }), { cls: 'ok' })));
          setPanel(manual);
          return waitUser();
        },
        human: async ({ node, context, step }) => {
          if (autoApprove && cfg.provider !== 'manual') return { approved: true, notes: 'Approved automatically' };
          const notes = h('textarea', { rows: 3, placeholder: 'Comments / requested changes…' });
          const panel = h('div', { class: 'card card-pad', style: { borderColor: 'var(--warn)' } },
            h('div', { class: 'row', style: { marginBottom: '10px' } }, h('span', { style: { fontSize: '22px' } }, '🧑'), h('div', null, h('h3', { style: { margin: 0 } }, step.title), h('div', { class: 'muted small' }, 'Human review' + (node.owner ? ' · ' + node.owner : '')))),
            node.instructions ? h('div', { class: 'callout warn', style: { marginBottom: '12px' } }, '📋', h('div', null, node.instructions)) : null,
            context ? h('div', { class: 'md card card-pad', style: { maxHeight: '420px', overflow: 'auto', marginBottom: '12px' }, html: md(context) }) : null,
            h('div', { class: 'field' }, h('div', { class: 'lbl' }, 'Comments'), notes),
            h('div', { class: 'row', style: { justifyContent: 'flex-end' } },
              btn('🔁 Request changes', () => { if (!notes.value.trim()) { toast('Say what to change', 'err'); notes.focus(); return; } pending.resolve({ approved: false, notes: notes.value }); }, { cls: '' }),
              btn('✅ Approve and continue', () => pending.resolve({ approved: true, notes: notes.value }), { cls: 'ok' })));
          setPanel(panel);
          return waitUser();
        },
        choose: async ({ edges, answer }) => {
          const panel = h('div', { class: 'card card-pad' }, h('h3', { style: { marginTop: 0 } }, '◆ Which way next?'),
            h('div', { class: 'muted small', style: { marginBottom: '10px' } }, 'The option was not recognized in the answer. Choose the branch:'),
            answer ? h('div', { class: 'md card card-pad', style: { marginBottom: '10px' }, html: md(answer) }) : null,
            h('div', { class: 'row wrap' }, ...edges.map((e) => btn('→ ' + (e.label || (wf.nodes.find((n) => n.id === e.to) || {}).title || e.to), () => pending.resolve(e), { cls: 'primary sm' }))));
          setPanel(panel);
          return waitUser();
        }
      };
      drawTimeline();
      let run;
      try { run = await C.runWorkflow(S.lib, wf, Object.assign({}, inputs), hooks); }
      catch (e) {
        toast('Error: ' + e.message, 'err', 6000); running = false; setState('error');
        status.innerHTML = '';
        status.append(h('span', { style: { fontSize: '20px' } }, '⚠'), h('b', null, 'Error: ' + e.message), h('div', { class: 'grow' }), btn('Run again', () => setup(), { cls: 'sm', icon: 'refresh' }));
        return;
      }
      running = false;
      setState(run.status);
      if (!page.isConnected) toast(`${wf.icon || '🔀'} ${wf.name}: ${run.status === 'completed' ? 'workflow completed' : run.status}`, run.status === 'completed' ? 'ok' : 'err', 5000);
      liveRun = run; viewing = null; drawTimeline();
      status.innerHTML = '';
      const ok = run.status === 'completed';
      status.append(h('span', { style: { fontSize: '20px' } }, ok ? '🎉' : run.status === 'cancelled' ? '⏹' : '⚠'), h('b', null, ok ? 'Workflow completed' : run.status === 'cancelled' ? 'Run stopped' : 'Error: ' + (run.error || '')),
        h('span', { class: 'muted small' }, ` · ${run.steps.length} steps`), h('div', { class: 'grow' }), btn('Run again', () => setup(), { cls: 'sm', icon: 'refresh' }));
      const report = C.runReport(run, wf);
      const where = await S.saveRun(run, report);
      main.innerHTML = '';
      const produced = C.runFiles(run);
      if (produced.length) main.append(filesCard(run, produced, where));
      main.append(h('div', { class: 'card card-pad' },
        h('div', { class: 'row wrap', style: { marginBottom: '12px' } }, h('h3', { style: { margin: 0 } }, '📄 Report'), h('div', { class: 'grow' }),
          where ? h('span', { class: 'chip st-stable' }, '💾 ' + where) : h('span', { class: 'chip' }, 'Saved in the browser history'),
          btn('Copy', () => copy(report), { cls: 'sm', icon: 'copy' }),
          btn('REPORT.md', () => download(run.id + '-REPORT.md', report), { cls: 'sm', icon: 'download' }),
          btn('run.json', () => download(run.id + '.run.json', JSON.stringify(run, null, 2), 'application/json'), { cls: 'sm', icon: 'download' }),
          btn('activity.log', () => download(run.id + '-activity.log', C.runLogText(run) + '\n'), { cls: 'sm', icon: 'download' })),
        h('div', { class: 'md', html: md(report) })));
    }
    // No cleanup: a started run keeps going in the background when you navigate away.
  };

  /** Activity log lines of one step (from run.log), for the step detail view. */
  function stepLog(run, s) {
    if (!run || !run.log) return null;
    const i = run.steps.indexOf(s);
    const lines = run.log.filter((e) => e.step === i);
    if (!lines.length) return null;
    const ICO = { tool: '🔧', text: '💬', think: '💭', warn: '⚠', info: '·', error: '✖', done: '', step: '', human: '' };
    return h('div', { style: { marginBottom: '12px' } }, h('div', { class: 'lbl small muted', style: { marginBottom: '4px' } }, 'Activity log'),
      h('div', { class: 'agent-log' }, ...lines.map((e) => h('div', { class: 'al-line ' + e.kind }, h('span', { class: 'al-t' }, C.fmtOffset(e.ms)), h('span', null, ICO[e.kind] != null ? ICO[e.kind] : '·'), h('span', null, e.text)))));
  }

  /* ---------- output files ---------- */
  function filesList(files) {
    return h('div', { class: 'attach-list' }, ...files.map((f) => h('div', { class: 'attach-row' },
      h('span', null, '📄'), h('span', { class: 'grow mono', title: f.path }, f.path), h('span', { class: 'muted small' }, f.content.length + ' chars'),
      h('button', { class: 'btn ghost icon sm', title: 'View', onclick: () => viewFile(f) }, icon('eye', 13)),
      h('button', { class: 'btn ghost icon sm', title: 'Download', onclick: () => download(f.path.split('/').pop(), f.content) }, icon('download', 13)))));
  }
  V.filesList = filesList;
  function viewFile(f) {
    modal({ title: f.path, titleIcon: '📄', size: 'wide', body: h('pre', { class: 'code-view', style: { maxHeight: '65vh' } }, f.content),
      foot: (close) => [btn('Copy', () => copy(f.content), { icon: 'copy' }), btn('Download', () => download(f.path.split('/').pop(), f.content), { icon: 'download' }), btn('Close', () => close(), { cls: 'primary' })] });
  }
  function filesCard(run, files, where) {
    const zipIt = () => download(run.id + '-files.zip', AIC.zip(files.map((f) => ({ path: f.path, data: f.content }))));
    const writeRepo = async () => {
      let dir;
      try { dir = await window.showDirectoryPicker({ id: 'aic-run-files', mode: 'readwrite' }); } catch (e) { return; }
      const ok = await AIC.confirmDialog(h('div', null, 'Write ', h('b', null, files.length + ' file(s)'), ' into «', h('b', null, dir.name), '»? Files with the same path will be overwritten.',
        h('ul', { class: 'small mono' }, ...files.map((f) => h('li', null, f.path)))), { title: 'Write generated files', ok: 'Write files' });
      if (!ok) return;
      try { await S.writeFilesTo(dir, files); toast(`✅ ${files.length} file(s) written to ${dir.name}`, 'ok', 4000); } catch (e) { toast('Error: ' + e.message, 'err', 5000); }
    };
    const missing = run.steps.flatMap((s) => (s.missingFiles || []).map((p) => p + ' (' + s.title + ')'));
    return h('div', { class: 'card card-pad' },
      h('div', { class: 'row wrap', style: { marginBottom: '12px' } }, h('h3', { style: { margin: 0 } }, `📄 Generated files (${files.length})`), h('div', { class: 'grow' }),
        where ? h('span', { class: 'chip st-stable' }, '💾 ' + where + '/files') : null,
        btn('Download ZIP', zipIt, { cls: 'sm', icon: 'download' }),
        S.fsSupported ? btn('Write to folder…', writeRepo, { cls: 'sm primary', icon: 'folder', title: 'Pick your repository root' }) : null),
      filesList(files),
      missing.length ? h('div', { class: 'callout warn small', style: { marginTop: '10px' } }, '⚠', h('div', null, 'Declared but not returned by the AI: ', missing.join(', '))) : null);
  }

  function promptBox(c) {
    let mode = 'full';
    const pre = h('pre', null, c.full);
    const seg = h('div', { class: 'btn-group', style: { margin: '6px 0' } });
    [['full', 'Full'], ['system', 'System'], ['user', 'User']].forEach(([k, l]) => seg.append(h('button', { class: 'btn sm' + (k === mode ? ' on' : ''), onclick: (e) => { mode = k; pre.textContent = c[k]; Array.from(seg.children).forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); } }, l)));
    return h('div', null, seg, h('div', { class: 'prompt-box' }, pre, h('button', { class: 'btn sm copy', title: 'Copy', onclick: () => copy(c[mode]) }, icon('copy', 13))));
  }

  /* ======================================================== *
   * Run history
   * ======================================================== */
  V.runs = function (root) {
    const page = h('div', { class: 'page' });
    page.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, '▶ Runs'), h('p', null, 'Launch workflows end to end and browse the history. With the folder connected, each run is saved in runs/<id>/ (run.json + REPORT.md).'))));
    const waiting = location.protocol.startsWith('http') ? V.reviewsSection() : null;
    if (waiting) page.append(waiting.el);
    const wfs = S.all('workflow');
    const live = activeRuns().sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
    const STATE = { running: ['⏳ Running', 'st-draft'], waiting: ['✋ Waiting for you', 'st-draft'], completed: ['✓ Completed', 'st-stable'], cancelled: ['⏹ Stopped', ''], error: ['⚠ Error', 'st-deprecated'] };
    if (live.length) page.append(h('div', { class: 'section-title' }, '⚡ Current session runs ', h('span', { class: 'muted small' }, '(keep going while you navigate)')),
      h('div', { class: 'card', style: { marginBottom: '18px' } }, h('table', { class: 'list-table' }, h('tbody', null, ...live.map((x) => h('tr', { onclick: () => go('#/run/' + encodeURIComponent(x.wfId)) },
        h('td', null, x.icon, ' ', h('b', null, x.name)),
        h('td', null, h('span', { class: 'chip ' + (STATE[x.state] || ['', ''])[1] }, (STATE[x.state] || [x.state])[0])),
        h('td', { class: 'muted small' }, timeAgo(x.startedAt)),
        h('td', { style: { textAlign: 'right' } }, btn('Open', () => go('#/run/' + encodeURIComponent(x.wfId)), { cls: 'sm', icon: 'play' }))))))));
    page.append(h('div', { class: 'section-title' }, '🚀 Launch'), wfs.length ? h('div', { class: 'grid cols-auto' }, ...wfs.map((w) => h('div', { class: 'card item-card', style: { '--tc': 'var(--c-workflow)' } },
      h('div', { class: 'ic-head' }, h('div', { class: 'ic-emoji' }, w.icon || '🔀'), h('div', { class: 'grow' }, h('div', { class: 'ic-title' }, w.name), h('div', { class: 'ic-id' }, w.nodes.filter((n) => n.type !== 'note').length + ' nodes'))),
      h('div', { class: 'ic-desc' }, w.description),
      h('div', { class: 'ic-foot' }, btn('Run', () => go('#/run/' + encodeURIComponent(w.id)), { cls: 'sm ok', icon: 'play' }), btn(S.project ? 'View' : 'Edit', () => go('#/workflow/' + encodeURIComponent(w.id)), { cls: 'sm ghost', icon: S.project ? 'eye' : 'edit' }))))) : h('div', { class: 'card empty' }, 'No workflows yet.'));
    const hist = h('div', { class: 'card' }, h('div', { class: 'empty' }, 'Loading…'));
    page.append(h('div', { class: 'section-title' }, '🕘 History ', h('span', { class: 'muted small' }, '(in this browser)')), hist);
    root.append(page);
    S.idb.runs().then((runs) => {
      runs = (runs || []).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
      hist.innerHTML = '';
      if (!runs.length) { hist.append(h('div', { class: 'empty' }, h('div', { class: 'e-ico' }, '🗒'), 'No runs yet.')); return; }
      hist.append(h('table', { class: 'list-table' }, h('thead', null, h('tr', null, h('th', null, 'Workflow'), h('th', null, 'Status'), h('th', null, 'Steps'), h('th', null, 'Duration'), h('th', null, 'When'), h('th', null, ''))),
        h('tbody', null, ...runs.map((r) => h('tr', { onclick: () => showRun(r) },
          h('td', null, h('b', null, r.workflowName), r.settings && r.settings.project ? [' ', h('span', { class: 'chip origin' }, '👥 ' + r.settings.project)] : null), h('td', null, h('span', { class: 'chip ' + (r.status === 'completed' ? 'st-stable' : r.status === 'error' ? 'st-deprecated' : 'st-draft') }, r.status)),
          h('td', null, r.steps.length), h('td', { class: 'muted small' }, r.durationMs != null ? C.fmtDuration(r.durationMs) : r.finishedAt ? C.fmtDuration(Date.parse(r.finishedAt) - Date.parse(r.startedAt)) : '—'), h('td', { class: 'muted small' }, timeAgo(r.startedAt)),
          h('td', null, h('button', { class: 'btn ghost icon sm', title: 'Remove from history', onclick: async (e) => { e.stopPropagation(); if (await confirmDialog('Remove this run from the browser history?')) { await S.idb.delRun(r.id); AIC.app.route(); } } }, icon('trash', 14))))))));
    });
    return waiting ? waiting.stop : undefined;
  };
  function showRun(r) {
    const wf = S.get('workflow', r.workflow);
    const report = C.runReport(r, wf);
    modal({
      title: r.workflowName, titleIcon: '📄', size: 'wide', body: h('div', { class: 'md', html: md(report) }),
      foot: (close) => [r.log && r.log.length ? btn('Download activity.log', () => download(r.id + '-activity.log', C.runLogText(r) + '\n'), { icon: 'download' }) : null, btn('Download REPORT.md', () => download(r.id + '-REPORT.md', report), { icon: 'download' }), btn('Copy', () => copy(report), { icon: 'copy' }), btn('Close', () => close(), { cls: 'primary' })]
    });
  }
})();
