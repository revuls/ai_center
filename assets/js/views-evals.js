/* AI Center · views-evals.js — skill evaluation cases, scoring and improvement loop */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, icon, btn, toast, md, download, confirmDialog } = AIC;
  const C = AIC.core;
  const E = AIC.evals;
  const S = AIC.store;
  const V = (AIC.views = AIC.views || {});

  const SESSIONS = new Map(); // skillId → page of a loop that is running or has an unread result

  V.skillEvals = function (root, id) {
    const kept = SESSIONS.get(id);
    if (kept) { root.append(kept.page); AIC.app.dirty = kept.dirty; return kept.leave; }
    const skill = S.get('skill', id);
    const page = h('div', { class: 'page' });
    root.append(page);
    if (!skill) { page.append(h('div', { class: 'card empty' }, 'Skill not found.')); return; }

    let suite; let broken = '';
    try { suite = E.suiteOf(skill); } catch (e) { broken = e.message; }
    suite = suite || E.normalizeSuite({});
    let dirty = false; let ctrl = null;
    const isDirty = () => dirty;
    const leave = () => { if (!ctrl) SESSIONS.delete(id); };
    AIC.app.dirty = isDirty;

    page.append(h('div', { class: 'page-head' },
      h('div', null, h('h1', null, '🧪 Evaluate · ', skill.icon || '🧩', ' ', skill.name), h('p', null, 'Score the skill on real tasks, with and without it, and let the AI improve it until it reaches your target. Nothing changes until you accept it.')),
      h('div', { class: 'actions' }, btn('Edit skill', () => AIC.app.openItem(S.get('skill', id) || skill), { icon: 'edit' }))));
    if (broken) page.append(h('div', { class: 'callout err', style: { marginBottom: '14px' } }, '⛔', h('div', null, broken, '. Saving here replaces that file.')));

    /* ---------- cases ---------- */
    const casesBox = h('div', { class: 'col', style: { gap: '10px' } });
    const issuesBox = h('div', { class: 'col', style: { gap: '4px', marginTop: '10px' } });
    const saveBtn = btn('Save cases', async () => {
      const now = S.get('skill', id);
      suite = E.normalizeSuite(suite);
      await S.save(Object.assign({}, now, { _files: Object.assign({}, now._files, { [E.SUITE_PATH]: E.suiteText(suite) }) }));
      dirty = false; drawCases(); toast('Cases saved with the skill', 'ok');
    }, { icon: 'save', cls: 'sm' });
    const changed = () => { dirty = true; refresh(); };
    function refresh() {
      saveBtn.disabled = !dirty;
      issuesBox.innerHTML = '';
      E.validateSuite(suite).forEach((i) => issuesBox.append(h('div', { class: 'small', style: { color: i.level === 'error' ? 'var(--err)' : 'var(--warn)' } }, i.level === 'error' ? '⛔ ' : '⚠ ', i.msg)));
      drawCost();
    }
    function checkRow(x, k) {
      const type = () => E.CHECK_TYPES.find((t) => t.value === k.type) || E.CHECK_TYPES[0];
      const value = h('input', { type: 'text', value: k.value, placeholder: type().hint, style: { flex: '1' }, oninput: (e) => { k.value = e.target.value; changed(); } });
      return h('div', { class: 'row', style: { gap: '6px', marginBottom: '5px', flexWrap: 'nowrap' } },
        h('select', { style: { width: '170px', flex: 'none' }, 'aria-label': 'Check type', onchange: (e) => { k.type = e.target.value; value.placeholder = type().hint; changed(); } }, ...E.CHECK_TYPES.map((t) => h('option', { value: t.value, selected: t.value === k.type }, t.label))),
        value,
        h('button', { class: 'btn ghost icon sm', title: 'Remove check', onclick: () => { x.checks.splice(x.checks.indexOf(k), 1); changed(); drawCases(); } }, icon('x', 13)));
    }
    function drawCases() {
      casesBox.innerHTML = '';
      if (!suite.cases.length) casesBox.append(h('div', { class: 'empty' }, h('div', { class: 'e-ico' }, '🧪'), 'No cases yet. Write them, or let the AI draft them and review the result.'));
      suite.cases.forEach((x) => casesBox.append(h('div', { class: 'card', style: { padding: '12px', boxShadow: 'none' } },
        h('div', { class: 'row', style: { marginBottom: '8px' } },
          h('input', { type: 'text', class: 'mono', value: x.id, 'aria-label': 'Case name', style: { width: '220px' }, onchange: (e) => { x.id = C.slugify(e.target.value) || x.id; e.target.value = x.id; changed(); } }),
          h('label', { class: 'check small', title: 'Kept hidden from the AI that rewrites the skill; used at the end to confirm the improvement is real' }, h('input', { type: 'checkbox', checked: !!x.holdout, onchange: (e) => { if (e.target.checked) x.holdout = true; else delete x.holdout; changed(); } }), 'Holdout'),
          h('div', { class: 'grow' }),
          h('button', { class: 'btn ghost icon sm', title: 'Remove case', onclick: () => { suite.cases.splice(suite.cases.indexOf(x), 1); changed(); drawCases(); } }, icon('trash', 14))),
        h('textarea', { rows: 3, value: x.prompt, placeholder: 'What a person would ask the AI', style: { marginBottom: '8px' }, oninput: (e) => { x.prompt = e.target.value; changed(); } }),
        ...x.checks.map((k) => checkRow(x, k)),
        btn('Add check', () => { x.checks.push({ type: 'judge', value: '' }); changed(); drawCases(); }, { cls: 'sm ghost', icon: 'plus' }))));
      refresh();
    }
    const addCase = () => {
      let n = suite.cases.length + 1; while (suite.cases.some((x) => x.id === 'case-' + n)) n++;
      suite.cases.push({ id: 'case-' + n, prompt: '', checks: [{ type: 'judge', value: '' }] }); changed(); drawCases();
    };

    /* ---------- engine and options ---------- */
    const cfg = AIC.ai.engineConfig();
    let judgeModel = '';
    const opts = Object.assign({}, E.DEFAULTS, { target: suite.target });
    const judgeBox = h('div');
    const drawJudge = () => {
      judgeBox.innerHTML = '';
      judgeBox.append(h('div', { class: 'field' }, h('div', { class: 'lbl' }, 'Model that judges and rewrites'),
        V.modelSelect(judgeModel, [{ label: 'Models', models: V.knownModels(cfg) }], { empty: 'Same model', onChange: (v) => { judgeModel = v; } }),
        h('div', { class: 'help' }, 'A stronger model than the one being tested gives fairer scores.')));
    };
    let lastProvider = cfg.provider;
    const engine = h('div', { onchange: () => { if (cfg.provider !== lastProvider) { lastProvider = cfg.provider; judgeModel = ''; drawJudge(); } } }, AIC.ai.enginePanel(cfg));
    const num = (label, key, help) => h('div', { class: 'field' }, h('div', { class: 'lbl' }, label), h('input', { type: 'number', min: 1, value: opts[key], oninput: (e) => { opts[key] = e.target.value; if (key === 'target') { const t = Number(e.target.value); if (t > 0 && t <= 100) { suite.target = t; changed(); } } drawCost(); } }), help ? h('div', { class: 'help' }, help) : null);
    const cost = h('div', { class: 'callout small', style: { margin: '10px 0' } });
    const drawCost = () => {
      const est = E.estimateCalls(suite, { repeat: Number(opts.repeat) || 1, maxRounds: Number(opts.maxRounds) || 1, maxCalls: Number(opts.maxCalls) || 1 });
      cost.innerHTML = ''; cost.append('🧮', h('div', null, 'Evaluate: ', h('b', null, est.evaluate), ' AI calls · Improve: up to ', h('b', null, est.loopMax), '. They count towards your plan or API bill.'));
    };

    /* ---------- run ---------- */
    const out = h('div', { class: 'col', style: { gap: '14px', marginTop: '16px' } });
    const actions = h('div', { class: 'row wrap' });
    const llm = (composed) => V.callLLM(Object.assign({}, cfg, { model: composed.role === 'run' ? cfg.model : judgeModel || cfg.model, allowAllTools: false, isolated: true }), composed, ctrl && ctrl.signal);
    const ready = () => {
      if (cfg.provider === 'manual') { toast('This makes many calls: choose an engine other than Manual', 'err'); return false; }
      if ((cfg.provider === 'anthropic' || cfg.provider === 'azure') && !cfg.apiKey) { toast('Enter the API key', 'err'); return false; }
      Object.assign(S.prefs.llm, cfg); S.savePrefs();
      return true;
    };
    const setBusy = (busy) => page.querySelectorAll('[data-lab]').forEach((b) => { b.disabled = busy; });
    /** Runs a task with a live panel; keeps the page alive if the user goes elsewhere. */
    async function work(title, task) {
      if (!ready()) return;
      ctrl = new AbortController(); setBusy(true);
      SESSIONS.set(id, { page, dirty: isDirty, leave });
      const phase = h('b', null, title); const log = h('div', { class: 'agent-log' });
      const line = (kind, t) => { log.append(h('div', { class: 'al-line ' + kind }, h('span', null, t))); while (log.childNodes.length > 400) log.firstChild.remove(); log.scrollTop = log.scrollHeight; };
      out.innerHTML = '';
      out.append(h('div', { class: 'card card-pad' }, h('div', { class: 'row', style: { marginBottom: '10px' } }, h('span', { class: 'spinner' }), phase, h('div', { class: 'grow' }), btn('Stop', () => ctrl.abort(), { cls: 'sm danger', icon: 'stop' })), log));
      try {
        await task({
          llm, signal: ctrl.signal,
          onEvent: (type, d) => {
            if (type === 'phase') { phase.textContent = d.text; line('info', '◆ ' + d.text); }
            if (type === 'case') line(d.score === 100 ? 'text' : 'warn', `${d.score === 100 ? '✔' : '●'} ${d.id} · ${d.score}`);
            if (type === 'round') line('tool', `${d.round.score} / 100${d.round.n ? (d.round.kept ? ' · better: kept' : ' · not better: discarded') + ' · ' + d.round.summary : ''}`);
          }
        });
      } catch (e) {
        out.innerHTML = '';
        out.append(h('div', { class: 'callout err' }, '⛔', h('div', null, e.name === 'AbortError' ? 'Stopped.' : e.message)));
      }
      ctrl = null; setBusy(false);
      if (page.isConnected) SESSIONS.delete(id); else toast(`🧪 ${skill.name}: finished. Open its evaluation to see the result.`, 'ok', 5000);
    }
    const stat = (label, value, extra) => h('div', { class: 'card card-pad' }, h('div', { class: 'small muted' }, label), h('div', { style: { fontSize: '26px', fontWeight: 750 } }, value), extra ? h('div', { class: 'small muted' }, extra) : null);
    const reportCard = (r) => h('div', { class: 'card card-pad' }, h('div', { class: 'row', style: { marginBottom: '8px' } }, h('h3', { style: { margin: 0 } }, '📄 Report'), h('div', { class: 'grow' }),
      btn('REPORT.md', () => download(`${r.kind}-${id}.md`, E.report(r)), { cls: 'sm', icon: 'download' }), btn('result.json', () => download(`${r.kind}-${id}.json`, JSON.stringify(r, null, 2), 'application/json'), { cls: 'sm', icon: 'download' })),
    h('div', { class: 'md', html: md(E.report(r)) }));
    const runEval = () => work('Evaluating…', async (hooks) => {
      const r = await E.evaluateSkill(S.get('skill', id), suite, opts, hooks);
      out.innerHTML = '';
      out.append(h('div', { class: 'grid cols-3' }, stat('With the skill', r.skill.score, 'target ' + r.target), stat('Without it', r.baseline.score), stat('Difference', (r.skill.score - r.baseline.score > 0 ? '+' : '') + Math.round((r.skill.score - r.baseline.score) * 10) / 10, r.calls + ' AI calls')), reportCard(r));
    });
    const runLoop = () => work('Improving…', async (hooks) => {
      const r = await E.improveSkill(S.get('skill', id), suite, opts, hooks);
      out.innerHTML = '';
      if (r.rounds.length) out.append(h('div', { class: 'grid cols-3' }, stat('Before', r.rounds[0].score, 'target ' + r.target), stat('Best version', r.best.score, r.rounds.length - 1 + ' round(s)'), stat('Holdout', r.holdout ? `${r.holdout.before} → ${r.holdout.after}` : '—', r.calls + ' AI calls')));
      const head = h('div', { class: 'callout ' + (r.accepted ? 'ok' : r.status === 'error' ? 'err' : 'info') }, r.accepted ? '✅' : 'ℹ️', h('div', null, h('b', null, E.STATUS_TEXT[r.status] + '. '), r.reason));
      out.append(head);
      if (r.accepted) {
        const foot = h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '12px' } },
          btn('Discard', () => { foot.remove(); toast('Nothing was changed'); }, { cls: 'ghost' }),
          btn('Accept and save', async () => {
            const now = S.get('skill', id);
            if (!now || now.body.trim() !== r.originalBody.trim()) { toast('The skill changed after this run: launch the loop again', 'err', 5000); return; }
            await S.save(E.applyBody(now, r.best.body));
            foot.replaceWith(h('div', { class: 'callout ok small', style: { marginTop: '12px' } }, '💾 Saved', now.version ? ` · version ${S.get('skill', id).version}` : ''));
          }, { cls: 'primary', icon: 'check' }));
        out.append(h('div', { class: 'card card-pad' }, h('h3', { style: { marginTop: 0 } }, '🔀 Proposed changes'),
          h('div', { class: 'code-view', style: { maxHeight: '460px', overflow: 'auto' } }, ...E.lineDiff(r.originalBody, r.best.body).map((d) => h('div', { style: d.op === '+' ? { background: 'rgba(24,160,88,.14)' } : d.op === '-' ? { background: 'rgba(217,54,62,.13)' } : {} }, d.op + ' ' + d.text))), foot));
      }
      out.append(reportCard(r));
    });
    const draft = async () => {
      if (suite.cases.length && !await confirmDialog('This replaces the cases on this page. The saved ones stay until you click «Save cases».', { title: 'Draft cases with AI', ok: 'Replace' })) return;
      work('Drafting cases…', async (hooks) => {
        suite = E.parseSuite(await hooks.llm(E.suitePrompt(S.get('skill', id), 8)));
        dirty = true; drawCases(); out.innerHTML = '';
        out.append(h('div', { class: 'callout ok' }, '✅', h('div', null, `${suite.cases.length} cases drafted. Review them before trusting a score: they decide what «better» means.`)));
      });
    };
    const lab = (b) => { b.dataset.lab = '1'; return b; };
    actions.append(lab(btn('Evaluate', runEval, { icon: 'play' })), lab(btn('Improve in a loop', runLoop, { icon: 'refresh', cls: 'primary' })));

    const left = h('div', { class: 'card card-pad' },
      h('div', { class: 'row wrap', style: { marginBottom: '12px' } }, h('h3', { style: { margin: 0 } }, 'Cases'), h('div', { class: 'grow' }), lab(btn('Draft with AI', draft, { cls: 'sm', icon: 'sparkle' })), btn('Add case', addCase, { cls: 'sm', icon: 'plus' }), saveBtn),
      casesBox, issuesBox);
    const right = h('div', { class: 'card card-pad' }, h('h3', { style: { marginTop: 0 } }, '⚙ Engine and limits'), engine, h('div', { style: { height: '10px' } }), judgeBox,
      h('div', { class: 'grid cols-2', style: { gap: '10px' } }, num('Target (0-100)', 'target'), num('Max. rounds', 'maxRounds'), num('Stop after rounds without improving', 'patience'), num('Max. AI calls', 'maxCalls'), num('Repeats per case', 'repeat', 'More repeats, less noise, more calls.')),
      C.skillResources(skill, '').length ? h('div', { class: 'callout warn small' }, '📎', h('div', null, 'Only SKILL.md is evaluated: its other files are not sent to the AI.')) : null,
      cost, actions);
    page.append(h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' } }, left, right), out);
    drawJudge(); drawCases();
    return leave;
  };
})();
