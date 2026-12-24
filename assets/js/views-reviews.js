/* AI Center · views-reviews.js — runs from the CLI or a schedule that stopped and wait for a person (through the local bridge) */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, btn, toast, modal, md, confirmDialog, timeAgo } = AIC;
  const V = (AIC.views = AIC.views || {});

  let count = 0;
  /** Reviews waiting, for the badge in the menu (last known value). */
  V.reviewCount = () => count;
  async function call(query, body) {
    const r = await fetch('/api/reviews' + (query || ''), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    const d = await r.json().catch(() => null);
    if (!d) throw new Error('This server is older than the page: restart it with node cli/aic.mjs serve');
    if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
    return d;
  }
  /** Waiting runs, newest first; empty without the bridge. */
  V.loadReviews = async () => {
    let items = [];
    try { items = (await call()).items || []; } catch (e) { /* no bridge: nothing to show */ }
    const n = items.filter((i) => !i.running).length;
    if (n !== count) { count = n; if (AIC.app.el) AIC.app.renderNav(); }
    return items;
  };
  const LABEL = { human: 'Review', choose: 'Choose', error: 'See error', skill: 'Review' };

  /** Section that keeps itself up to date; returns { el, stop }. It takes no space when nothing is waiting. */
  V.reviewsSection = function () {
    const box = h('div'); let last = ''; let alive = true;
    const draw = async () => {
      const items = await V.loadReviews(); const key = JSON.stringify(items);
      if (!alive || key === last) return; last = key; box.innerHTML = '';
      if (!items.length) return;
      box.append(h('div', { class: 'section-title' }, '✋ Waiting for you ', h('span', { class: 'muted small' }, '(started from the terminal or a schedule)')),
        h('div', { class: 'card', style: { marginBottom: '18px' } }, h('table', { class: 'list-table' }, h('tbody', null, ...items.map((i) => h('tr', { onclick: () => V.openReview(i.key, draw) },
          h('td', null, h('b', null, i.name), h('div', { class: 'muted small' }, i.title)),
          h('td', null, i.running ? h('span', { class: 'chip st-draft' }, '⏳ Continuing') : i.kind === 'error' ? h('span', { class: 'chip st-deprecated' }, '⚠ Error') : h('span', { class: 'chip st-draft' }, '✋ Waiting')),
          h('td', { class: 'muted small' }, i.schedule ? '⏰ ' + i.schedule : 'Terminal'),
          h('td', { class: 'muted small' }, timeAgo(i.since)),
          h('td', { style: { textAlign: 'right' } }, i.running ? null : btn(LABEL[i.kind], (e) => { e.stopPropagation(); V.openReview(i.key, draw); }, { cls: 'sm primary' }))))))));
    };
    draw(); const timer = setInterval(() => { if (!document.hidden) draw(); }, 4000);
    return { el: box, stop: () => { alive = false; clearInterval(timer); } };
  };

  V.openReview = async function (key, onDone) {
    let d; try { d = await call('?key=' + encodeURIComponent(key)); } catch (e) { toast(e.message, 'err', 6000); if (onDone) onDone(); return; }
    if (d.running) { toast('This run is continuing now'); return; }
    const notes = h('textarea', { rows: 3, placeholder: 'Comments / requested changes…' });
    let dlg; let busy = false;
    const send = async (action, extra) => {
      if (busy) return; busy = true;
      try { await call('', Object.assign({ key, at: d.at, action, notes: notes.value }, extra)); } catch (e) { toast(e.message, 'err', 7000); busy = false; return; }
      dlg.close(); toast(action === 'discard' ? 'Discarded' : 'Done: the run goes on in the background', 'ok');
      if (onDone) onDone();
    };
    const discard = async () => { if (await confirmDialog('Discard this run? It will not continue and leaves this list. What it produced so far is kept.', { danger: true, ok: 'Discard' })) send('discard'); };
    const main = {
      human: () => [btn('🔁 Request changes', () => { if (!notes.value.trim()) { toast('Say what to change', 'err'); notes.focus(); return; } send('changes'); }), btn('✅ Approve and continue', () => send('approve'), { cls: 'ok' })],
      choose: () => (d.options || []).map((o) => btn('→ ' + o, () => send('option', { option: o }), { cls: 'primary' })),
      error: () => [btn('Retry from this step', () => send('retry'), { cls: 'primary', icon: 'refresh' })],
      skill: () => [btn('✅ Save this version', () => send('approve'), { cls: 'ok' })]
    }[d.kind]();
    dlg = modal({
      title: `${d.name} · ${d.title}`, titleIcon: '🧑', size: 'wide', focus: false,
      body: h('div', null,
        d.instructions ? h('div', { class: 'callout ' + (d.kind === 'error' ? 'err' : 'warn'), style: { marginBottom: '12px' } }, d.kind === 'error' ? '⚠' : '📋', h('div', null, d.instructions)) : null,
        d.content ? h('div', { class: 'md card card-pad', style: { maxHeight: '46vh', overflow: 'auto', marginBottom: '12px' }, html: md(d.content) }) : null,
        d.files.length ? h('details', { style: { marginBottom: '12px' } }, h('summary', { style: { cursor: 'pointer' } }, `📄 Files produced so far (${d.files.length})`), V.filesList(d.files)) : null,
        d.kind === 'human' ? h('div', { class: 'field' }, h('div', { class: 'lbl' }, 'Comments'), notes) : null,
        d.log && d.kind !== 'human' ? h('details', { style: { marginBottom: '12px' } }, h('summary', { style: { cursor: 'pointer' } }, 'Output of the last attempt'), h('pre', { class: 'code-view' }, d.log)) : null,
        d.cwd ? h('div', { class: 'muted small' }, 'The AI worked in ', h('span', { class: 'mono' }, d.cwd), '. Check the changes there too.') : null),
      foot: () => [btn('Discard run', discard, { cls: 'ghost' }), h('div', { class: 'grow' }), ...main]
    });
  };
})();
