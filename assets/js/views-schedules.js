/* AI Center · views-schedules.js — workflows and skills that run by themselves (through the local bridge) */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, btn, toast, modal, md, confirmDialog, timeAgo } = AIC;
  const C = AIC.core;
  const D = AIC.schedule;
  const S = AIC.store;
  const V = (AIC.views = AIC.views || {});

  const RESULT = { completed: ['✓ Completed', 'st-stable'], 'pending-review': ['✋ Waiting for you', 'st-draft'], failed: ['⚠ Failed', 'st-deprecated'], timeout: ['⏱ Time limit', 'st-deprecated'], skipped: ['Skipped: still running', ''], changed: ['Not run: file changed', 'st-draft'], invalid: ['Not run: not valid', 'st-deprecated'], discarded: ['Discarded', ''] };
  const ENGINES = [['claude-code', '✳️ Claude Code'], ['copilot', '🐙 GitHub Copilot CLI'], ['codex', '⬛ Codex CLI'], ['ollama', '🟢 Ollama (local)']];
  const when = (iso) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fld = (label, el, help) => h('div', { class: 'field' }, h('div', { class: 'lbl' }, label), el, help ? h('div', { class: 'help' }, help) : null);
  const select = (value, options, onChange) => h('select', { onchange: (e) => onChange(e.target.value) }, ...options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));

  async function api(body) {
    const r = await fetch('/api/schedules', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    const d = await r.json().catch(() => null);
    if (!d) throw new Error('bridge');
    if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
    return d;
  }

  V.schedules = function (root) {
    const page = h('div', { class: 'page' }); root.append(page);
    const box = h('div', { class: 'col', style: { gap: '12px' } });
    const add = btn('New schedule', () => editor(null, draw), { cls: 'primary', icon: 'plus' }); add.disabled = true;
    const waiting = V.reviewsSection();
    page.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, '⏰ Schedules'), h('p', null, 'Workflows and skill improvements that run by themselves on this computer, even with AI Center closed. If it is asleep at that time they run when it wakes up; if it is off, that run is lost.')), h('div', { class: 'actions' }, add)), waiting.el, box);
    let alive = true; let last = '';
    async function draw(quiet) {
      let d;
      try { d = await api(); } catch (e) {
        if (!alive || quiet) return;
        box.innerHTML = '';
        box.append(h('div', { class: 'callout err' }, '⛔', h('div', null, 'Schedules need the local bridge. Start (or restart) the app with ', h('code', null, 'node cli/aic.mjs serve'), ' and open the URL it prints.')));
        return;
      }
      if (!alive) return;
      const key = JSON.stringify(d); if (quiet && key === last) return; last = key;
      add.disabled = false; box.innerHTML = '';
      if (!d.supported) box.append(h('div', { class: 'callout warn' }, '⚠', h('div', null, 'Turning schedules on from here needs macOS. On other systems, ', h('code', null, 'node cli/aic.mjs schedule on <id>'), ' prints the line for crontab.')));
      if (!d.items.length) box.append(h('div', { class: 'card empty' }, h('div', { class: 'e-ico' }, '⏰'), 'No schedules yet.'));
      d.items.forEach((x) => box.append(card(x)));
    }
    const act = async (id, action, done) => {
      try { await api({ id, action }); if (done) toast(done, 'ok'); } catch (e) { toast(e.message, 'err', 7000); }
      draw();
    };
    function card(x) {
      if (!x.schedule) return h('div', { class: 'card card-pad' }, h('b', null, x.id), h('div', { class: 'small', style: { color: 'var(--err)' } }, x.error));
      const s = x.schedule; const active = x.state !== 'off';
      const target = s.workflow ? S.get('workflow', s.workflow) : S.get('skill', s.skill);
      const chip = (r) => h('span', { class: 'chip ' + (RESULT[r.status] || ['', ''])[1], title: r.detail || '' }, (RESULT[r.status] || [r.status])[0]);
      const errors = x.issues.filter((i) => i.level === 'error');
      return h('div', { class: 'card card-pad' },
        h('div', { class: 'row wrap' },
          h('label', { class: 'check', title: active ? 'Turn off' : 'Turn on' }, h('span', { class: 'switch' }, h('input', { type: 'checkbox', checked: active, 'aria-label': 'On', onchange: (e) => act(x.id, e.target.checked ? 'on' : 'off') }), h('span'))),
          h('div', { class: 'grow' }, h('div', { style: { fontWeight: 700 } }, s.name || x.id),
            h('div', { class: 'muted small' }, s.workflow ? '🔀 ' : s.action === 'eval' ? '🧪 Evaluate ' : '🔁 Improve ', (target && target.name) || s.workflow || s.skill, ' · ', D.describeCron(s.cron), ' ', h('span', { class: 'mono' }, s.cron))),
          x.running ? h('span', { class: 'chip st-draft' }, '⏳ Running since ' + when(x.running)) : x.next ? h('span', { class: 'chip' }, 'Next: ' + when(x.next)) : null,
          btn('Run now', () => act(x.id, 'run', 'Started'), { cls: 'sm', icon: 'play' }),
          btn('Edit', () => editor(x, draw), { cls: 'sm', icon: 'edit' }),
          btn('Delete', async () => { if (await confirmDialog(`Delete «${s.name || x.id}»? The results of its past runs are kept.`, { danger: true, ok: 'Delete' })) act(x.id, 'delete', 'Deleted'); }, { cls: 'sm ghost', icon: 'trash' })),
        x.state === 'changed' ? h('div', { class: 'callout warn small', style: { marginTop: '10px' } }, '⚠', h('div', { class: 'grow' }, 'Its file changed after it was turned on, so it will not run until you review it.'), btn('Turn on again', () => act(x.id, 'on'), { cls: 'sm' })) : null,
        x.state === 'broken' ? h('div', { class: 'callout warn small', style: { marginTop: '10px' } }, '⚠', h('div', { class: 'grow' }, 'The Node.js version it uses was removed.'), btn('Fix', () => act(x.id, 'on'), { cls: 'sm' })) : null,
        errors.length ? h('div', { class: 'callout err small', style: { marginTop: '10px' } }, '⛔', h('div', null, errors.map((i) => i.msg).join(' '))) : null,
        x.history.length ? h('details', { style: { marginTop: '10px' } }, h('summary', { class: 'small', style: { cursor: 'pointer' } }, 'Last run ', timeAgo(x.history[0].startedAt), ' ', chip(x.history[0])),
          h('table', { class: 'list-table', style: { marginTop: '6px' } }, h('tbody', null, ...x.history.map((r) => h('tr', { onclick: () => showResult(x, r) }, h('td', null, when(r.startedAt)), h('td', null, chip(r)), h('td', { class: 'muted small' }, C.fmtDuration(Date.parse(r.finishedAt) - Date.parse(r.startedAt)))))))) : null);
    }
    async function showResult(x, r) {
      let d;
      try { const q = await fetch('/api/schedules/result?' + new URLSearchParams({ id: x.id, run: r.id }), { cache: 'no-store' }); d = await q.json(); if (!q.ok) throw new Error(d.error); } catch (e) { toast(e.message, 'err'); return; }
      const review = r.status === 'pending-review' && (await V.loadReviews()).find((i) => i.key.startsWith(`schedules/${x.id}/${r.id}/`));
      modal({
        title: (x.schedule.name || x.id) + ' · ' + when(r.startedAt), titleIcon: '📄', size: 'wide',
        body: h('div', null, r.detail ? h('div', { class: 'callout err small' }, r.detail) : null,
          r.status === 'pending-review' ? h('div', { class: 'callout warn small', style: { marginBottom: '10px' } }, '✋', h('div', null, review ? 'Read what it did so far, then click Review to answer.' : 'This run is no longer waiting.')) : null,
          d.report ? h('div', { class: 'md', html: md(d.report) }) : null,
          d.log ? h('details', { open: !d.report }, h('summary', { style: { cursor: 'pointer' } }, 'Output'), h('pre', { class: 'code-view' }, d.log)) : null,
          !d.report && !d.log ? h('div', { class: 'muted' }, 'This run left no output.') : null,
          h('div', { class: 'muted small mono', style: { marginTop: '10px' } }, d.folder)),
        foot: (close) => [btn('Close', () => close(), { cls: review ? 'ghost' : 'primary' }), review ? btn('Review', () => { close(); V.openReview(review.key, draw); }, { cls: 'primary' }) : null]
      });
    }
    draw();
    const timer = setInterval(() => { if (!document.hidden && !document.querySelector('details[open]')) draw(true); }, 5000);
    return () => { alive = false; clearInterval(timer); waiting.stop(); };
  };

  /** Simple timing ↔ cron. Anything else is edited as cron. */
  function timing(cron) {
    const m = String(cron).match(/^(\d+) (\d+|\*) (\d+|\*) \* (\*|1-5|[0-6])$/);
    if (!m) return { kind: 'custom', time: '09:00', day: '1', date: '1' };
    const time = String(m[2] === '*' ? 9 : m[2]).padStart(2, '0') + ':' + m[1].padStart(2, '0');
    if (m[2] === '*') return m[3] === '*' && m[4] === '*' ? { kind: 'hour', time, day: '1', date: '1' } : { kind: 'custom', time, day: '1', date: '1' };
    if (m[3] !== '*') return m[4] === '*' ? { kind: 'month', time, day: '1', date: m[3] } : { kind: 'custom', time, day: '1', date: '1' };
    return { kind: m[4] === '*' ? 'day' : m[4] === '1-5' ? 'work' : 'week', time, day: /^\d$/.test(m[4]) ? m[4] : '1', date: '1' };
  }
  function toCron(t, custom) {
    const [hh, mm] = t.time.split(':').map(Number);
    return { hour: `${mm} * * * *`, day: `${mm} ${hh} * * *`, work: `${mm} ${hh} * * 1-5`, week: `${mm} ${hh} * * ${t.day}`, month: `${mm} ${hh} ${t.date} * *`, custom }[t.kind];
  }

  function editor(x, onSaved) {
    const s = x ? C.clone(x.schedule) : { name: '', workflow: '', cron: '0 9 * * 1-5', inputs: {}, provider: 'claude-code', autoApprove: false, maxMinutes: 120, notify: 'always' };
    s.inputs = s.inputs || {};
    let kind = s.skill ? 'skill' : 'workflow'; const t = timing(s.cron);
    const body = h('div', { class: 'col', style: { gap: '4px' } });
    const issuesBox = h('div', { class: 'col', style: { gap: '4px' } }); const nextBox = h('div', { class: 'help' });
    const idFor = () => {
      if (x) return x.id;
      return C.slugify(s.name || s.workflow || s.skill || '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
    };
    const clean = () => { const o = Object.assign({}, s); if (kind === 'skill') { delete o.workflow; delete o.inputs; } else { delete o.skill; delete o.action; } return o; };
    const check = () => {
      let next = null; try { next = D.nextRun(s.cron); } catch (e) { /* shown below */ }
      nextBox.textContent = next ? 'Next run: ' + when(next.toISOString()) : '';
      issuesBox.innerHTML = '';
      const chosen = kind === 'skill' ? s.skill : s.workflow;
      if (chosen) D.validate(S.lib, idFor() || 'x', clean()).forEach((i) => issuesBox.append(h('div', { class: 'small', style: { color: i.level === 'error' ? 'var(--err)' : 'var(--warn)' } }, i.level === 'error' ? '⛔ ' : '⚠ ', i.msg)));
    };
    const text = (obj, key, ph, type) => h('input', { type: type || 'text', value: obj[key] == null ? '' : obj[key], placeholder: ph || '', oninput: (e) => { obj[key] = e.target.value; check(); } });
    const model = (key, empty) => V.modelSelect(s[key], [{ label: 'Models', models: C.modelList(S.lib, s.provider) }], { empty, onChange: (v) => { s[key] = v; } });
    function draw() {
      body.innerHTML = '';
      const evaluable = S.all('skill').filter((k) => k._files && k._files['evals/evals.json']);
      body.append(fld('What to run', h('div', { class: 'row', style: { gap: '8px' } },
        select(kind, [['workflow', '🔀 Workflow'], ['skill', '🧩 Skill']], (v) => { kind = v; if (v === 'skill') s.action = s.action || 'improve'; draw(); }),
        kind === 'workflow' ? select(s.workflow || '', [['', '— Choose —'], ...S.all('workflow').map((w) => [w.id, w.name])], (v) => { s.workflow = v; draw(); })
          : select(s.skill || '', [['', '— Choose —'], ...evaluable.map((k) => [k.id, k.name])], (v) => { s.skill = v; draw(); }),
        kind === 'skill' ? select(s.action, [['improve', 'Improve in a loop'], ['eval', 'Only evaluate']], (v) => { s.action = v; check(); }) : null),
      kind === 'skill' ? 'Only skills with saved evaluation cases are listed.' : null));
      const wf = kind === 'workflow' && S.get('workflow', s.workflow);
      if (wf) wf.inputs.forEach((i) => body.append(fld([i.label || i.name, i.required ? h('span', { class: 'req' }, '*') : null],
        i.type === 'file' || i.type === 'folder' ? text(s.inputs, i.name, `/full/path (${i.type})`) : h('textarea', { rows: 2, value: s.inputs[i.name] || '', placeholder: i.description || '', oninput: (e) => { s.inputs[i.name] = e.target.value; check(); } }),
        'The same value is used in every run.')));
      body.append(fld('Name', text(s, 'name', wf ? wf.name : 'e.g. Morning summary')));
      const setT = () => { s.cron = toCron(t, s.cron); check(); };
      body.append(fld('When', h('div', { class: 'row', style: { gap: '8px' } },
        select(t.kind, [['day', 'Every day'], ['work', 'Monday to Friday'], ['week', 'Every week'], ['month', 'Every month'], ['hour', 'Every hour'], ['custom', 'Custom (cron)']], (v) => { t.kind = v; setT(); draw(); }),
        t.kind === 'week' ? select(t.day, [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['0', 'Sunday']], (v) => { t.day = v; setT(); }) : null,
        t.kind === 'month' ? select(t.date, Array.from({ length: 28 }, (_, i) => [String(i + 1), 'Day ' + (i + 1)]), (v) => { t.date = v; setT(); }) : null,
        t.kind === 'custom' ? text(s, 'cron', 'minute hour day month weekday') : h('input', { type: 'time', value: t.time, title: t.kind === 'hour' ? 'Only the minutes are used' : '', style: { width: '130px', flex: 'none' }, onchange: (e) => { if (e.target.value) { t.time = e.target.value; setT(); } } }))), nextBox);
      body.append(fld('AI engine', select(s.provider, ENGINES, (v) => { s.provider = v; s.model = ''; s.judgeModel = ''; draw(); }), 'API engines are not available: scheduled runs never store keys.'),
        fld('Model', model('model', kind === 'workflow' ? 'Default (steps and agents use their own)' : 'Default model')));
      if (kind === 'skill') body.append(fld('Model that judges and rewrites', model('judgeModel', 'Same model')));
      if (kind === 'workflow') {
        const cwd = text(s, 'cwd', 'Default: the AI Center folder'); cwd.style.flex = '1';
        body.append(fld('Working folder', h('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } }, cwd, btn('Browse…', async () => { const p = await V.pickServerFolder(s.cwd); if (p) { s.cwd = p; cwd.value = p; } }, { cls: 'sm', icon: 'folder' }))));
      }
      body.append(h('div', { class: 'grid cols-2', style: { gap: '10px' } },
        fld('Time limit (minutes)', text(s, 'maxMinutes', '120', 'number')),
        fld('Notifications', select(s.notify, [['always', 'Always'], ['problems', 'Only when it needs me'], ['never', 'Never']], (v) => { s.notify = v; }))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.autoApprove, onchange: (e) => { s.autoApprove = e.target.checked; check(); } }), kind === 'skill' ? 'Save the improved skill without asking me' : 'Approve human reviews automatically'),
      h('div', { style: { height: '8px' } }), issuesBox);
      check();
    }
    draw();
    const save = async (close, on) => {
      const id = idFor();
      if (!id) { toast('Choose what to run', 'err'); return; }
      try { await api({ action: 'save', id, schedule: Object.assign(clean(), { name: s.name || (S.get(kind, s[kind]) || {}).name || id }), overwrite: !!x, on }); }
      catch (e) { toast(e.message, 'err', 7000); onSaved(); return; }
      close(); toast(on ? 'Saved and turned on' : 'Saved', 'ok'); onSaved();
    };
    modal({
      title: x ? 'Edit schedule' : 'New schedule', titleIcon: '⏰', size: 'wide', body,
      foot: (close) => [btn('Cancel', () => close(), { cls: 'ghost' }), !x || x.state === 'off' ? btn('Save without turning on', () => save(close, false)) : null, btn('Save and turn on', () => save(close, true), { cls: 'primary', icon: 'check' })]
    });
  }
})();
