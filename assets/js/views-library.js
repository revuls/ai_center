/* AI Center · views-library.js — home, lists, editor and "use" */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, icon, btn, toast, modal, copy, md, menu, popover, confirmDialog, typeColor, timeAgo, EMOJIS } = AIC;
  const C = AIC.core;
  const S = AIC.store;
  const V = (AIC.views = AIC.views || {});
  const go = (x) => AIC.app.go(x);
  const label = (opts, v) => (opts.find((o) => o.value === v) || {}).label || v;

  /* ======================================================== *
   * Item card
   * ======================================================== */
  /** Where an item comes from, when a project is selected. */
  function originChip(it) {
    if (!S.project) return null;
    if (it._replaces) return h('span', { class: 'chip origin', title: `${S.project.name} uses its own version instead of the common one` }, '↺ replaces common');
    return it._project ? h('span', { class: 'chip origin', title: 'Only in this project' }, '👥 own') : null;
  }
  function itemCard(it) {
    const t = C.TYPES[it.type];
    const fav = h('button', { class: 'fav' + (S.isFav(it) ? ' on' : ''), title: 'Favorite', onclick: (e) => { e.stopPropagation(); S.toggleFav(it); fav.classList.toggle('on'); fav.textContent = S.isFav(it) ? '★' : '☆'; } }, S.isFav(it) ? '★' : '☆');
    const extra = [];
    if (it.type === 'workflow') extra.push(h('span', { class: 'chip' }, `${it.nodes.filter((n) => n.type !== 'note').length} nodes`));
    if (it.type === 'prompt') { const n = C.extractVars(it.body).length; if (n) extra.push(h('span', { class: 'chip' }, `${n} variable${n > 1 ? 's' : ''}`)); }
    if (it.type === 'agent' && it.skills.length) extra.push(h('span', { class: 'chip' }, `🧩 ${it.skills.length}`));
    if (it.type === 'instruction') extra.push(h('span', { class: 'chip mono' }, it.global ? 'global' : (it.applyTo || '**')));
    return h('div', { class: 'card item-card', style: { '--tc': typeColor(it.type) }, onclick: () => AIC.app.openItem(it) },
      fav,
      h('div', { class: 'ic-head' },
        h('div', { class: 'ic-emoji' }, it.icon || t.icon),
        h('div', { class: 'grow' }, h('div', { class: 'ic-title' }, it.name), h('div', { class: 'ic-id' }, t.singular + ' · ' + it.id))),
      h('div', { class: 'ic-desc' }, it.description || h('i', { class: 'muted' }, 'No description')),
      it.author || it.area ? h('div', { class: 'ic-owner' },
        it.author ? h('span', { title: 'Author' }, '👤 ' + it.author) : null,
        it.area ? h('span', { title: 'Tribe / Area' }, '🏢 ' + it.area) : null) : null,
      h('div', { class: 'ic-foot' },
        originChip(it),
        h('span', { class: 'chip st-' + it.status }, label(C.STATUS, it.status)),
        ...extra,
        ...it.audience.slice(0, 2).map((a) => h('span', { class: 'chip' }, label(C.AUDIENCES, a))),
        ...it.tags.slice(0, 3).map((tg) => h('span', { class: 'chip accent' }, '#' + tg))));
  }
  V.itemCard = itemCard;

  /* ======================================================== *
   * Home
   * ======================================================== */
  V.dashboard = function (root) {
    const cfg = S.lib.config;
    const page = h('div', { class: 'page' });
    page.append(h('div', { class: 'hero' },
      h('div', { class: 'hero-art' }, '✦'),
      h('h1', null, cfg.workspace || 'AI Center'),
      h('p', null, cfg.description || 'The team framework for working with AI: prompts, agents, skills, knowledge, tools and E2E workflows, all in versionable files and ready for GitHub Copilot, Copilot M365 and any AI.'),
      h('div', { class: 'actions' },
        S.project ? btn('See its workflows', () => go('#/library/workflow'), { cls: 'primary', icon: 'play' }) : btn('Design a workflow', () => go('#/workflow/new'), { cls: 'primary', icon: 'sparkle' }),
        btn('Export to Copilot', () => go('#/export'), { icon: 'export' }),
        btn('Quick guide', () => go('#/guide'), { icon: 'book' }))));

    if (S.mode !== 'folder' && !S.lib.items.length) {
      page.append(h('div', { class: 'callout info', style: { marginBottom: '18px' } }, 'ℹ️',
        h('div', null, h('b', null, 'The library is empty. '), 'Connect the framework folder (the one containing ', h('code', null, 'library/'), ') to load the files, or create your first item.')));
    }
    page.append(h('div', { class: 'grid cols-4' }, ...C.TYPE_ORDER.map((t) => h('div', { class: 'card stat', style: { '--tc': typeColor(t) }, onclick: () => go('#/library/' + t) },
      h('div', { class: 's-ico' }, C.TYPES[t].icon), h('div', null, h('div', { class: 's-num' }, S.all(t).length), h('div', { class: 's-lbl' }, C.TYPES[t].label)))),
    (() => {
      const issues = S.issues(); const err = issues.filter((i) => i.level === 'error').length; const warn = issues.filter((i) => i.level === 'warn').length;
      return h('div', { class: 'card stat', style: { '--tc': err ? 'var(--err)' : warn ? 'var(--warn)' : 'var(--ok)' }, onclick: () => go('#/health') },
        h('div', { class: 's-ico' }, err ? '🩹' : warn ? '🩺' : '💚'), h('div', null, h('div', { class: 's-num' }, err + warn), h('div', { class: 's-lbl' }, err ? `${err} errors · ${warn} warnings` : warn ? 'quality warnings' : 'all good')));
    })()));

    const favs = S.prefs.favorites.map((k) => S.lib.items.find((i) => S.keyOf(i) === k)).filter(Boolean);
    const recent = S.prefs.recent.map((r) => S.lib.items.find((i) => S.keyOf(i) === r.k)).filter(Boolean).filter((i) => !favs.includes(i));
    if (favs.length) page.append(h('div', { class: 'section-title' }, '★ Favorites'), h('div', { class: 'grid cols-auto' }, ...favs.slice(0, 6).map(itemCard)));
    if (recent.length) page.append(h('div', { class: 'section-title' }, '🕘 Recent'), h('div', { class: 'grid cols-auto' }, ...recent.slice(0, 6).map(itemCard)));
    const wfs = S.all('workflow');
    if (wfs.length) page.append(h('div', { class: 'section-title' }, '🔀 Workflows ', h('span', { class: 'muted small' }, 'ready to run E2E')), h('div', { class: 'grid cols-auto' }, ...wfs.slice(0, 6).map(itemCard)));

    page.append(h('div', { class: 'section-title' }, '🧭 What do you want to do?'),
      h('div', { class: 'grid cols-3' },
        quick('🧑‍💻', 'I am a developer', 'Agents and prompts for Copilot in the IDE, per-language instructions and feature, bugfix and PR workflows.', () => go('#/library/all?aud=dev')),
        quick('🎯', 'I am a Product Owner', 'Refine stories, acceptance criteria, prioritization and release notes; also in Copilot M365.', () => go('#/library/all?aud=po')),
        quick('💼', 'I work in business', 'Prompts ready for Copilot M365 (Outlook, Teams, Word) and no-code declarative agents.', () => go('#/library/all?aud=business')),
        quick('🔀', 'Automate a process', 'Drag agents, prompts, skills and human reviews onto a canvas and run it end to end.', () => go('#/workflow/new')),
        quick('📦', 'Take it to my repo', 'Generate .github/agents, prompts, skills, instructions, mcp.json and AGENTS.md in one click.', () => go('#/export')),
        quick('📖', 'Learn to work with AI', 'Concepts, when to use each piece and team best practices.', () => go('#/guide'))));
    root.append(page);
    return S.on((what) => { if (what !== 'load' && (location.hash === '' || location.hash === '#/')) AIC.app.route(); });
  };
  function quick(ico, title, desc, onClick) {
    return h('div', { class: 'card card-pad', style: { cursor: 'pointer' }, onclick: onClick },
      h('div', { style: { fontSize: '24px', marginBottom: '6px' } }, ico), h('div', { style: { fontWeight: 700, marginBottom: '4px' } }, title), h('div', { class: 'muted small' }, desc));
  }

  /* ======================================================== *
   * List
   * ======================================================== */
  V.list = function (root, typeArg) {
    const [type, qs] = String(typeArg).split('?');
    const params = new URLSearchParams(qs || '');
    const state = { q: '', status: '', aud: params.get('aud') || '', target: '', tag: '', author: '', area: '', origin: '', sort: 'name', view: S.prefs.view || 'grid' };
    const page = h('div', { class: 'page' });
    const isType = !!C.TYPES[type];
    const title = isType ? C.TYPES[type].label : type === 'favs' ? 'Favorites' : S.project ? S.project.name : 'Whole library';
    const desc = isType ? C.TYPES[type].help : type === 'favs' ? 'Your items marked with ★ (stored only in this browser).' : S.project ? 'Everything this project works with: its own pieces, the common ones it uses and what they need.' : 'All framework items.';
    page.append(h('div', { class: 'page-head' },
      h('div', null, h('h1', null, isType ? C.TYPES[type].icon + ' ' : '', title), h('p', null, desc)),
      S.project ? null : h('div', { class: 'actions' },
        isType ? btn('New ' + C.TYPES[type].singular.toLowerCase(), () => go(type === 'workflow' ? '#/workflow/new' : '#/new/' + type), { cls: 'primary', icon: 'plus' }) : null,
        btn('Import', () => V.importDialog(), { icon: 'upload' }))));
    const allTags = C.uniq(S.lib.items.flatMap((i) => i.tags)).sort();
    const NO_AREA = '__none__';
    const toOpts = (vals) => vals.map((v) => ({ value: v, label: v }));
    const search = h('input', { type: 'search', placeholder: 'Filter…', oninput: (e) => { state.q = e.target.value; draw(); } });
    const sel = (opts, key, ph) => h('select', { onchange: (e) => { state[key] = e.target.value; draw(); } }, h('option', { value: '' }, ph), ...opts.map((o) => h('option', { value: o.value, selected: state[key] === o.value }, o.label)));
    const viewBtns = h('div', { class: 'btn-group', style: { marginLeft: 'auto' } },
      h('button', { class: 'btn sm' + (state.view === 'grid' ? ' on' : ''), title: 'Cards', onclick: () => setView('grid') }, icon('layout', 14)),
      h('button', { class: 'btn sm' + (state.view === 'table' ? ' on' : ''), title: 'Table', onclick: () => setView('table') }, icon('list', 14)));
    const setView = (v) => { state.view = v; S.prefs.view = v; S.savePrefs(); viewBtns.children[0].classList.toggle('on', v === 'grid'); viewBtns.children[1].classList.toggle('on', v === 'table'); draw(); };
    page.append(h('div', { class: 'toolbar' }, search,
      !isType ? sel(C.TYPE_ORDER.map((t) => ({ value: t, label: C.TYPES[t].label })), 'type', 'Type: all') : null,
      S.project ? sel([{ value: 'own', label: 'Own' }, { value: 'replaces', label: 'Replaces common' }, { value: 'common', label: 'Common' }], 'origin', 'Origin: all') : null,
      sel(C.AUDIENCES, 'aud', 'Audience: all'), sel(C.TARGETS, 'target', 'AI: all'), sel(C.STATUS, 'status', 'Status: all'),
      sel([...toOpts(C.ownerValues(S.lib, 'area')), { value: NO_AREA, label: 'Unassigned' }], 'area', 'Tribe/Area: all'),
      sel(toOpts(C.ownerValues(S.lib, 'author')), 'author', 'Author: all'),
      allTags.length ? sel(allTags.map((t) => ({ value: t, label: '#' + t })), 'tag', 'Tag: all') : null,
      sel([{ value: 'name', label: 'Sort: name' }, { value: 'updated', label: 'Sort: recent' }], 'sort', 'Sort'),
      viewBtns));
    const out = h('div');
    page.append(out);
    function draw() {
      let items = S.lib.items;
      if (isType) items = items.filter((i) => i.type === type);
      if (type === 'favs') items = S.prefs.favorites.map((k) => items.find((i) => S.keyOf(i) === k)).filter(Boolean);
      if (state.type) items = items.filter((i) => i.type === state.type);
      if (state.origin) items = items.filter((i) => state.origin === (i._replaces ? 'replaces' : i._project ? 'own' : 'common'));
      if (state.aud) items = items.filter((i) => i.audience.includes(state.aud) || i.audience.includes('all'));
      if (state.target) items = items.filter((i) => i.targets.includes(state.target) || i.targets.includes('any') || !i.targets.length);
      if (state.status) items = items.filter((i) => i.status === state.status);
      if (state.tag) items = items.filter((i) => i.tags.includes(state.tag));
      if (state.area) items = items.filter((i) => state.area === NO_AREA ? !i.area : i.area === state.area);
      if (state.author) items = items.filter((i) => i.author === state.author);
      if (state.q) { const q = C.norm(state.q); items = items.filter((i) => C.norm([i.name, i.id, i.description, i.tags.join(' '), i.author, i.area, i.body].join(' ')).includes(q)); }
      items = items.slice().sort(state.sort === 'updated' ? (a, b) => String(b.updated || '').localeCompare(String(a.updated || '')) : (a, b) => String(a.name).localeCompare(String(b.name), 'en'));
      out.innerHTML = '';
      if (!items.length) {
        out.append(h('div', { class: 'card empty' }, h('div', { class: 'e-ico' }, isType ? C.TYPES[type].icon : '🔎'),
          h('div', null, state.q || state.origin || state.aud || state.status || state.tag || state.area || state.author ? 'No results with those filters.' : 'Nothing here yet.'),
          isType && !S.project ? h('div', { style: { marginTop: '12px' } }, btn('Create the first one', () => go(type === 'workflow' ? '#/workflow/new' : '#/new/' + type), { cls: 'primary', icon: 'plus' })) : null));
        return;
      }
      if (state.view === 'table') {
        out.append(h('div', { class: 'card' }, h('table', { class: 'list-table' },
          h('thead', null, h('tr', null, h('th', null, 'Name'), h('th', null, 'Type'), h('th', null, 'Description'), h('th', null, 'Author'), h('th', null, 'Tribe / Area'), h('th', null, 'Status'), h('th', null, 'Updated'))),
          h('tbody', null, ...items.map((it) => h('tr', { onclick: () => AIC.app.openItem(it) },
            h('td', null, h('b', null, (it.icon || C.TYPES[it.type].icon) + ' ' + it.name), h('div', { class: 'muted small mono' }, it.id), originChip(it)),
            h('td', null, h('span', { class: 'chip type', style: { background: typeColor(it.type) } }, C.TYPES[it.type].singular)),
            h('td', { class: 'small', style: { maxWidth: '480px' } }, it.description),
            h('td', { class: 'small' }, it.author || ''),
            h('td', { class: 'small' }, it.area || ''),
            h('td', null, h('span', { class: 'chip st-' + it.status }, label(C.STATUS, it.status))),
            h('td', { class: 'small muted' }, it.updated || '')))))));
      } else out.append(h('div', { class: 'grid cols-auto' }, ...items.map(itemCard)));
    }
    draw();
    root.append(page);
    setTimeout(() => search.focus(), 0);
    return S.on(draw);
  };

  /* ======================================================== *
   * Form fields
   * ======================================================== */
  function fieldWidget(f, item, onChange) {
    const set = (v) => { item[f.key] = v; onChange(f.key); };
    const v = item[f.key];
    switch (f.kind) {
      case 'text': return h('input', { type: 'text', value: v || '', placeholder: f.placeholder || '', oninput: (e) => set(e.target.value) });
      case 'model': return V.preferredModel(v, set);
      case 'combo': {
        const dl = 'dl-' + Math.random().toString(36).slice(2);
        return h('div', null,
          h('input', { type: 'text', value: v || '', list: dl, placeholder: f.placeholder || '', oninput: (e) => set(e.target.value) }),
          h('datalist', { id: dl }, ...C.ownerValues(S.lib, f.key).map((o) => h('option', { value: o }))));
      }
      case 'readonly': return h('input', { type: 'text', value: v || '—', readOnly: true, disabled: true });
      case 'textarea': return h('textarea', { rows: 3, value: v || '', placeholder: f.placeholder || '', oninput: (e) => set(e.target.value) });
      case 'select': return h('select', { onchange: (e) => set(e.target.value) }, ...f.options.map((o) => h('option', { value: o.value, selected: (v || '') === o.value }, o.label)));
      case 'bool': return h('label', { class: 'check' }, h('span', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!v, onchange: (e) => set(e.target.checked) }), h('span')), h('span', { class: 'small' }, v ? 'Yes' : 'No'));
      case 'emoji': {
        const b = h('button', { class: 'emoji-btn', type: 'button', onclick: () => {
          const p = popover(b, h('div', { class: 'emoji-pop' }, ...EMOJIS.map((em) => h('button', { onclick: () => { set(em); b.textContent = em; p.close(); } }, em)),
            h('button', { title: 'Remove', onclick: () => { set(''); b.textContent = C.TYPES[item.type].icon; p.close(); } }, '∅')));
        } }, v || C.TYPES[item.type].icon);
        return b;
      }
      case 'multi': {
        const cur = new Set(v || []);
        return h('div', { class: 'multi' }, ...f.options.map((o) => {
          const el = h('span', { class: 'opt' + (cur.has(o.value) ? ' on' : ''), onclick: () => { cur.has(o.value) ? cur.delete(o.value) : cur.add(o.value); el.classList.toggle('on'); set(Array.from(cur)); } }, o.label);
          return el;
        }));
      }
      case 'tags': case 'list': return tagInput(v || [], set, { suggest: f.suggest || (f.key === 'tags' ? C.uniq(S.lib.items.flatMap((i) => i.tags)) : null), list: f.kind === 'list', placeholder: f.kind === 'list' ? 'Escribe y pulsa Enter' : 'Add and press Enter' });
      case 'ref': {
        const opts = S.all(f.ref).filter((x) => x.id !== item.id || x.type !== item.type);
        return h('select', { onchange: (e) => set(e.target.value) }, h('option', { value: '' }, '— None —'), ...opts.map((o) => h('option', { value: o.id, selected: v === o.id }, (o.icon || C.TYPES[f.ref].icon) + ' ' + o.name)));
      }
      case 'refs': return refsInput(f.ref, v || [], set, item);
      case 'kv': return kvInput(v || {}, set);
      default: return h('input', { type: 'text', value: v || '', oninput: (e) => set(e.target.value) });
    }
  }
  function tagInput(values, set, opts) {
    opts = opts || {};
    let vals = values.slice();
    const wrap = h('div', { class: 'tag-input', onclick: () => inp.focus() });
    const dl = 'dl-' + Math.random().toString(36).slice(2);
    const inp = h('input', { type: 'text', placeholder: opts.placeholder, list: opts.suggest ? dl : null });
    const draw = () => {
      wrap.innerHTML = '';
      vals.forEach((v, i) => wrap.append(h('span', { class: 'chip' + (opts.list ? '' : ' accent'), title: v }, opts.list ? (v.length > 60 ? v.slice(0, 58) + '…' : v) : v,
        h('span', { class: 'x', onclick: (e) => { e.stopPropagation(); vals.splice(i, 1); set(vals.slice()); draw(); } }, '×'))));
      wrap.append(inp);
      if (opts.suggest) wrap.append(h('datalist', { id: dl }, ...opts.suggest.filter((s) => !vals.includes(s)).map((s) => h('option', { value: s }))));
    };
    const add = () => {
      const parts = opts.list ? [inp.value.trim()] : inp.value.split(',').map((s) => s.trim());
      parts.filter(Boolean).forEach((p) => { if (!vals.includes(p)) vals.push(p); });
      inp.value = ''; set(vals.slice()); draw(); inp.focus();
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || (!opts.list && e.key === ',')) { e.preventDefault(); add(); }
      if (e.key === 'Backspace' && !inp.value && vals.length) { vals.pop(); set(vals.slice()); draw(); inp.focus(); }
    });
    inp.addEventListener('blur', () => { if (inp.value.trim()) add(); });
    inp.addEventListener('change', () => { if (!opts.list && opts.suggest && opts.suggest.includes(inp.value)) add(); });
    draw();
    return wrap;
  }
  function refsInput(type, values, set, self) {
    let vals = values.slice();
    const wrap = h('div', { class: 'col', style: { gap: '6px' } });
    const draw = () => {
      wrap.innerHTML = '';
      const list = h('div', { class: 'chips' });
      vals.forEach((id, i) => {
        const it = S.get(type, id);
        list.append(h('span', { class: 'chip', style: it ? null : { borderColor: 'var(--err)', color: 'var(--err)' }, title: it ? it.description : 'Does not exist' },
          (it && it.icon) || C.TYPES[type].icon, ' ', it ? it.name : id + ' ⚠',
          h('span', { class: 'x', onclick: () => { vals.splice(i, 1); set(vals.slice()); draw(); } }, '×')));
      });
      const avail = S.all(type).filter((x) => !vals.includes(x.id) && !(self && x.type === self.type && x.id === self.id));
      const add = h('button', { class: 'btn sm', type: 'button', disabled: !avail.length, onclick: () => {
        menu(add, avail.map((x) => ({ icon: x.icon || C.TYPES[type].icon, label: x.name, desc: x.description.slice(0, 80), onClick: () => { vals.push(x.id); set(vals.slice()); draw(); } })));
      } }, icon('plus', 13), h('span', null, avail.length ? 'Add' : 'No more'));
      wrap.append(list, h('div', null, add));
    };
    draw();
    return wrap;
  }
  function kvInput(obj, set) {
    let rows = Object.entries(obj);
    const wrap = h('div');
    const emit = () => { const o = {}; rows.forEach(([k, v]) => { if (k) o[k] = v; }); set(o); };
    const draw = () => {
      wrap.innerHTML = '';
      rows.forEach((r, i) => wrap.append(h('div', { class: 'kv-row' },
        h('input', { type: 'text', value: r[0], placeholder: 'KEY', class: 'mono', oninput: (e) => { r[0] = e.target.value; emit(); } }),
        h('input', { type: 'text', value: r[1], placeholder: '${input:KEY}', class: 'mono', oninput: (e) => { r[1] = e.target.value; emit(); } }),
        h('button', { class: 'btn ghost icon sm', type: 'button', onclick: () => { rows.splice(i, 1); emit(); draw(); } }, icon('x', 14)))));
      wrap.append(btn('Add', () => { rows.push(['', '']); draw(); }, { cls: 'sm', icon: 'plus' }));
    };
    draw();
    return wrap;
  }
  V.fieldWidget = fieldWidget;
  V.tagInput = tagInput;
  V.refsInput = refsInput;

  /* ======================================================== *
   * Editor
   * ======================================================== */
  const TEMPLATES = {
    prompt: '# Context\n{{context: Describe the situation}}\n\n# Task\nAct as … and {{task}}.\n\n# Requirements\n- …\n\n# Output format\n- Answer in English.\n- Use headings and lists.\n',
    agent: '# Mission\nYou are …. Your goal is ….\n\n# How you work\n1. Understand the context and ask only what is essential.\n2. …\n\n# Rules\n- Never make up data; state your assumptions.\n- …\n\n# Output format\n- …\n',
    skill: '# Skill name\n\n## When to use it\n- …\n\n## Procedure\n1. …\n2. …\n\n## Quality checklist\n- [ ] …\n\n## Example\n…\n',
    instruction: '- Use …\n- Avoid …\n- Before …, …\n',
    knowledge: '# Title\n\n## Summary\n…\n\n## Details\n…\n',
    mcp: 'What this server is for, which tools it exposes and which permissions it needs.\n',
    hook: [
      '#!/usr/bin/env bash',
      '# Reads the event JSON from stdin. Exit 0 = continue · exit 2 = block (the reason on stderr goes back to the agent).',
      'set -euo pipefail',
      'input="$(cat)"',
      '',
      '# Fail safe: do nothing when the hook does not apply',
      'case "$input" in',
      '  *"something to check"*) ;;',
      '  *) exit 0 ;;',
      'esac',
      '',
      'echo "Blocked by hook: explain why and what to do instead." >&2',
      'exit 2',
      ''
    ].join('\n')
  };
  V.editor = function (root, type, id, fromQuery) {
    if (!C.TYPES[type]) { root.append(h('div', { class: 'page' }, 'Unknown type')); return; }
    if (type === 'workflow') { go('#/workflow/' + (id || 'new')); return; }
    const existing = id ? S.get(type, id) : null;
    if (id && !existing) { root.append(h('div', { class: 'page' }, h('div', { class: 'card empty' }, h('div', { class: 'e-ico' }, '🔎'), 'No existe ', h('code', null, type + ':' + id), h('div', { style: { marginTop: '10px' } }, btn('Back', () => go('#/library/' + type)))))); return; }
    let draft = existing ? C.clone(existing) : C.newItem(type, { body: TEMPLATES[type] || '', author: S.prefs.author, area: S.prefs.area, targets: (S.lib.config.defaultTargets || []).slice() });
    if (existing && existing._files) draft._files = Object.assign({}, existing._files);
    // A draft generated with AI re-renders the editor with the new content (still unsaved)
    const aiDraft = V._aiDraft && V._aiDraft.type === type && V._aiDraft.id === (id || null) ? V._aiDraft.draft : null;
    V._aiDraft = null;
    if (aiDraft) draft = aiDraft;
    const prevKey = existing ? S.keyOf(existing) : null;
    let dirty = false; let idTouched = !!existing;
    const ro = !!S.project;
    const T = C.TYPES[type];
    const page = h('div', { class: 'page' });
    const markDirty = () => { if (ro) return; dirty = true; saveBtn.classList.add('primary'); saveBtn.querySelector('span:last-child').textContent = 'Save'; };

    const nameIn = h('input', { type: 'text', class: 'title-in', readOnly: ro, value: draft.name, placeholder: 'Name of the ' + T.singular.toLowerCase(), oninput: (e) => {
      draft.name = e.target.value;
      if (!idTouched) { draft.id = S.uniqueId(type, draft.name); idIn.value = draft.id; }
      markDirty();
    } });
    const idIn = h('input', { type: 'text', class: 'mono', value: draft.id, placeholder: 'file-id', oninput: (e) => { idTouched = true; draft.id = C.slugify(e.target.value); markDirty(); }, onblur: () => { idIn.value = draft.id; } });
    const saveBtn = btn(existing ? 'Saved' : 'Save', () => save(), { icon: 'save', cls: existing ? '' : 'primary', title: 'Save (⌘/Ctrl+S)' });

    async function save() {
      if (ro) return;
      if (!draft.name.trim()) { toast('Enter a name', 'err'); nameIn.focus(); return; }
      if (!draft.id) draft.id = S.uniqueId(type, draft.name);
      const clash = S.get(type, draft.id);
      if (clash && S.keyOf(clash) !== prevKey) { toast('There is already a ' + T.singular.toLowerCase() + ' with id «' + draft.id + '»', 'err'); return; }
      try {
        const files = draft._files;
        const copyIt = C.clone(Object.assign({}, draft, { _files: undefined }));
        if (files) copyIt._files = Object.assign({}, files);
        const saved = await S.save(copyIt, prevKey);
        dirty = false;
        toast(S.mode === 'folder' ? '💾 Saved to library/' + C.pathFor(saved) : 'Saved in this browser (connect the folder to write files)', 'ok');
        const target = `#/item/${type}/${encodeURIComponent(saved.id)}`;
        if (location.hash !== target) { AIC.app.dirty = null; go(target); }
        else { saveBtn.classList.remove('primary'); saveBtn.querySelector('span:last-child').textContent = 'Saved'; }
      } catch (e) { toast('Error saving: ' + e.message, 'err', 5000); }
    }

    const moreBtn = h('button', { class: 'btn icon', title: 'More actions', onclick: () => menu(moreBtn, [
      ro ? null : { icon: 'dup', label: 'Duplicate', onClick: () => duplicate() },
      { icon: 'download', label: 'Download file', desc: S.fileOf(Object.assign({}, draft, { id: draft.id || 'new' })), onClick: () => { const f = C.itemToFile(draft); AIC.download(f.path.split('/').pop(), f.content); } },
      { icon: 'copy', label: 'Copy source file', onClick: () => copy(C.itemToFile(draft).content) },
      existing && !ro ? '-' : null,
      existing && !ro ? { icon: 'trash', label: 'Delete', onClick: () => del() } : null
    ], { align: 'right' }) }, icon('menu'));
    const duplicate = () => {
      const c = C.clone(draft); c.id = S.uniqueId(type, draft.name + ' copy'); c.name = draft.name + ' (copy)'; c.status = 'draft'; S.claim(c);
      S.save(c).then((it) => { toast('Duplicated'); AIC.app.openItem(it); });
    };
    const del = async () => {
      const used = C.usagesOf(S.lib, type, existing.id);
      const ok = await confirmDialog(h('div', null, 'Delete «', h('b', null, existing.name), '»? ', S.mode === 'folder' ? 'This will delete the file ' : '', S.mode === 'folder' ? h('code', null, C.pathFor(existing)) : null,
        used.length ? h('div', { class: 'callout warn', style: { marginTop: '10px' } }, '⚠ Used by: ' + used.map((u) => u.name).join(', ')) : null), { danger: true, ok: 'Delete' });
      if (!ok) return;
      await S.remove(existing); dirty = false; toast('Deleted'); go('#/library/' + type);
    };

    const aiBtn = btn(existing || aiDraft ? 'Improve with AI' : 'Generate with AI', () => AIC.ai.generateItem(type, draft, (patch) => {
      const next = Object.assign(C.clone(Object.assign({}, draft, { _files: undefined })), patch);
      if (draft._files) next._files = Object.assign({}, draft._files);
      if (!existing && !idTouched) next.id = S.uniqueId(type, next.name);
      V._aiDraft = { type, id: id || null, draft: next };
      AIC.app.route();
    }), { icon: 'sparkle', title: 'Write or rewrite this ' + T.singular.toLowerCase() + ' with an AI engine (Copilot CLI, API or copy/paste)' });
    const useActions = ro ? [] : [aiBtn];
    if (type === 'skill' && existing && !ro) useActions.push(btn('Evaluate', () => go('#/evals/' + encodeURIComponent(existing.id)), { icon: 'play', title: 'Score this skill on real tasks and improve it in a loop' }));
    if (ro && existing) useActions.push(V.shareButton(existing));
    if (type === 'prompt') useActions.push(btn('Use', () => V.usePrompt(draft), { icon: 'play', cls: 'primary' }));
    if (type === 'agent') useActions.push(btn('Use / deploy', (e) => V.useAgent(draft, e.currentTarget), { icon: 'play' }));

    page.append(h('div', { class: 'editor-head' },
      h('a', { href: '#/library/' + type, class: 'btn ghost sm' }, '← ', T.label),
      h('span', { class: 'chip type', style: { background: typeColor(type) } }, T.singular),
      nameIn,
      existing ? originChip(existing) : null,
      h('div', { class: 'actions' }, ...useActions.filter(Boolean), ro ? null : saveBtn, moreBtn)));

    // ---- metadata panel
    const meta = h('div', { class: 'card card-pad meta', inert: ro });
    const fieldEls = {};
    meta.append(h('div', { class: 'field' }, h('div', { class: 'lbl' }, 'ID / file name'), idIn,
      h('div', { class: 'help mono' })));
    const pathHelp = meta.querySelector('.help');
    const updPath = () => { pathHelp.textContent = S.fileOf(Object.assign({}, draft, { id: draft.id || '…' })); };
    updPath();
    idIn.addEventListener('input', updPath);
    nameIn.addEventListener('input', updPath);
    C.FIELDS[type].filter((f) => f.key !== 'name').forEach((f) => {
      const w = fieldWidget(f, draft, (k) => {
        markDirty();
        if (k === 'global' && fieldEls.applyTo) fieldEls.applyTo.classList.toggle('hidden', !!draft.global);
        if (k === 'event' && fieldEls.matcher) fieldEls.matcher.classList.toggle('hidden', !(C.hookEvent(draft.event) || {}).matcher);
        if (k === 'bool' || f.kind === 'bool') { const s = el.querySelector('.check .small'); if (s) s.textContent = draft[f.key] ? 'Yes' : 'No'; }
      });
      const el = h('div', { class: 'field' },
        h('div', { class: 'lbl' }, f.label, f.required ? h('span', { class: 'req' }, '*') : null), w, f.help ? h('div', { class: 'help' }, f.help) : null);
      fieldEls[f.key] = el;
      meta.append(el);
    });
    if (type === 'instruction' && draft.global && fieldEls.applyTo) fieldEls.applyTo.classList.add('hidden');
    if (type === 'hook' && fieldEls.matcher && !(C.hookEvent(draft.event) || {}).matcher) fieldEls.matcher.classList.add('hidden');

    // ---- body
    let tab = 'edit';
    const ta = h('textarea', { class: 'code', readOnly: ro, spellcheck: 'false', value: draft.body, placeholder: 'Write in Markdown…', oninput: () => { draft.body = ta.value; markDirty(); updVars(); } });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !ro) { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); draft.body = ta.value; markDirty(); }
    });
    const preview = h('div', { class: 'preview md hidden' });
    const outPrev = h('div', { class: 'preview hidden' });
    const varsBox = h('div', { class: 'chips' });
    const updVars = () => {
      varsBox.innerHTML = '';
      if (type !== 'prompt' && type !== 'agent') return;
      const vars = C.extractVars(draft.body);
      if (vars.length) varsBox.append(h('span', { class: 'small muted' }, 'Variables:'), ...vars.map((v) => h('span', { class: 'chip accent var-chip', title: v.placeholder }, v.name)));
      else if (type === 'prompt') varsBox.append(h('span', { class: 'small muted' }, 'Tip: use {{variable}} or {{variable: hint}} for fillable fields'));
    };
    const updPreview = () => {
      preview.innerHTML = md(draft.body);
      outPrev.innerHTML = '';
      outPrev.append(exportPreview(draft));
    };
    const tabs = h('div', { class: 'body-tabs' });
    const setTab = (t) => {
      tab = t;
      Array.from(tabs.querySelectorAll('button[data-t]')).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
      ta.classList.toggle('hidden', t !== 'edit'); preview.classList.toggle('hidden', t !== 'preview'); outPrev.classList.toggle('hidden', t !== 'out');
      if (t !== 'edit') updPreview();
    };
    const insertMenu = h('button', { class: 'btn sm ghost', onclick: () => menu(insertMenu, snippets(type).map((s) => ({ label: s.label, desc: s.desc, onClick: () => { ta.focus(); ta.setRangeText(s.text, ta.selectionStart, ta.selectionEnd, 'end'); draft.body = ta.value; markDirty(); updVars(); } })), { align: 'right' }) }, icon('wand', 14), h('span', null, 'Insert'));
    tabs.append(
      h('button', { 'data-t': 'edit', class: 'on', onclick: () => setTab('edit') }, '✏️ ', C.BODY_LABEL[type]),
      h('button', { 'data-t': 'preview', onclick: () => setTab('preview') }, '👁 Preview'),
      h('button', { 'data-t': 'out', onclick: () => setTab('out') }, '📦 How it exports'),
      h('div', { class: 'right' }, varsBox, ro ? null : insertMenu));
    const bodyCard = h('div', { class: 'card body-card' }, tabs, ta, preview, outPrev);

    const side = h('div', { class: 'col', style: { gap: '14px' } }, bodyCard);
    if (type === 'skill') side.append(resourcesCard(draft, markDirty, ro));
    side.append(bestPracticesCard(type));
    if (existing) {
      const used = C.usagesOf(S.lib, type, existing.id);
      if (used.length) side.append(h('div', { class: 'card card-pad' }, h('div', { style: { fontWeight: 700, marginBottom: '8px' } }, '🔗 Used in'), h('div', { class: 'chips' }, ...used.map((u) => h('a', { href: '#', class: 'chip', onclick: (e) => { e.preventDefault(); AIC.app.openItem(u); } }, (u.icon || C.TYPES[u.type].icon) + ' ' + u.name)))));
      const issues = C.lint({ config: S.lib.config, items: [existing, ...S.lib.items.filter((i) => i !== existing)] }).filter((i) => i.type === type && i.id === existing.id);
      if (issues.length) side.append(h('div', { class: 'card card-pad' }, h('div', { style: { fontWeight: 700, marginBottom: '6px' } }, '🩺 Quality'), ...issues.map((i) => h('div', { class: 'row small', style: { alignItems: 'flex-start', marginBottom: '4px' } }, h('span', { class: 'lvl ' + i.level, style: { width: '8px', height: '8px', borderRadius: '50%', marginTop: '6px', flex: 'none' } }), i.msg))));
    }
    page.append(h('div', { class: 'editor' }, meta, side));
    updVars();
    root.append(page);
    if (!existing) setTimeout(() => nameIn.focus(), 0);
    AIC.app.dirty = () => dirty;
    if (aiDraft) markDirty();
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  };

  /* Best practices of the type (same list «Generate with AI» and lint use) */
  function bestPracticesCard(type) {
    const list = C.bestPractices(type);
    return h('details', { class: 'card card-pad' },
      h('summary', { style: { cursor: 'pointer', fontWeight: 700 } }, '✅ Best practices for a ' + C.TYPES[type].singular.toLowerCase(), h('span', { class: 'small muted', style: { fontWeight: 400 } }, ' · ' + list.length + ' rules, checked in 🩺 Quality')),
      h('ul', { class: 'small', style: { margin: '8px 0 0', paddingLeft: '18px' } }, ...list.map((r) => h('li', { style: { marginBottom: '4px' } }, r))));
  }

  /* Skill resources: every file in the skill folder (scripts, templates, references, assets…) */
  const fmtSize = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  function resourcesCard(draft, markDirty, ro) {
    draft._files = draft._files || {};
    const box = h('div', { class: 'card card-pad' });
    const changed = () => { markDirty(); draw(); };
    const put = (path, content) => {
      const p = C.safeRelPath(path);
      if (!p || /^SKILL\.md$/i.test(p)) { toast('Invalid path: ' + path, 'err'); return false; }
      draft._files[p] = content; return true;
    };
    const addFiles = async (folder) => {
      const entries = await AIC.pickLocal({ folder, keepRoot: true });
      if (!entries.length) return;
      let base = '';
      if (!folder) {
        const v = await AIC.promptDialog('Folder inside the skill', 'references/', { help: 'Where to put the file(s), e.g. scripts/, templates/, references/, assets/. Leave empty for the skill root.' });
        if (v === null) return;
        base = v.trim().replace(/^\/+|\/+$/g, '');
        base = base ? base + '/' : '';
      }
      let n = 0; const skipped = [];
      for (const e of entries) {
        if (e.path.split('/').some((seg) => seg === '.DS_Store' || seg === '.git' || seg === 'node_modules')) continue;
        if (e.file.size > C.RESOURCE_MAX_BYTES) { skipped.push(e.path); continue; }
        if (put(base + e.path, C.contentFromBytes(new Uint8Array(await e.file.arrayBuffer())))) n++;
      }
      if (skipped.length) toast(`Skipped (larger than ${C.RESOURCE_MAX_BYTES / 1048576} MB): ${skipped.join(', ')}`, 'err', 6000);
      if (n) { toast(`📎 ${n} file(s) added — remember to save`, 'ok'); changed(); }
    };
    const editFile = (p) => {
      const ta = h('textarea', { class: 'code', rows: 22, readOnly: ro, spellcheck: 'false', value: draft._files[p] });
      modal({
        title: p, titleIcon: '📄', size: 'wide', body: ta,
        foot: (close) => ro ? [btn('Close', () => close(), { cls: 'primary' })] : [btn('Cancel', () => close(), { cls: 'ghost' }), btn('Apply', () => { draft._files[p] = ta.value; close(); changed(); }, { cls: 'primary', icon: 'check' })]
      });
    };
    const newFile = async () => {
      const v = await AIC.promptDialog('New text file', 'templates/new-template.md', { help: 'Path inside the skill folder.' });
      if (!v) return;
      const p = C.safeRelPath(v);
      if (p && draft._files[p] !== undefined) { toast('That file already exists', 'err'); return; }
      if (put(v, '')) { changed(); editFile(p); }
    };
    const addBtn = h('button', { class: 'btn sm', onclick: () => menu(addBtn, [
      { icon: '📄', label: 'Add file(s)…', desc: 'Into a folder of the skill', onClick: () => addFiles(false) },
      { icon: '📁', label: 'Add folder…', desc: 'Keeps its name and structure', onClick: () => addFiles(true) },
      { icon: '✏️', label: 'New text file…', desc: 'e.g. templates/report.md', onClick: () => newFile() }
    ], { align: 'right' }) }, icon('plus', 13), h('span', null, 'Add'));
    function draw() {
      box.innerHTML = '';
      const paths = Object.keys(draft._files).sort();
      box.append(h('div', { class: 'row wrap', style: { marginBottom: '8px' } }, h('b', null, '📎 Skill resources'),
        h('span', { class: 'muted small' }, paths.length ? `${paths.length} file(s)` : ''), h('div', { class: 'grow' }), ro ? null : addBtn));
      if (!paths.length) box.append(h('div', { class: 'muted small' }, 'Scripts, templates, references, images… Every file in the skill folder travels with it on export (GitHub Copilot, Claude Code, Cursor, any AI).'));
      box.append(h('div', { class: 'attach-list' }, ...paths.map((p) => {
        const c = draft._files[p]; const bin = C.isBinary(c);
        return h('div', { class: 'attach-row' }, h('span', null, bin ? '🗃' : C.isExecutable(p, c) ? '⚙️' : '📄'),
          h('span', { class: 'grow mono', title: p }, p), h('span', { class: 'muted small' }, fmtSize(C.contentSize(c))),
          !bin ? h('button', { class: 'btn ghost icon sm', title: ro ? 'View' : 'Edit', onclick: () => editFile(p) }, icon(ro ? 'eye' : 'edit', 13)) : null,
          h('button', { class: 'btn ghost icon sm', title: 'Download', onclick: () => AIC.download(p.split('/').pop(), new Blob([C.contentToData(c)])) }, icon('download', 13)),
          ro ? null : h('button', { class: 'btn ghost icon sm', title: 'Remove', onclick: async () => { if (await confirmDialog(h('div', null, 'Remove ', h('code', null, p), ' from the skill? It is deleted from the folder when you save.'), { danger: true, ok: 'Remove' })) { delete draft._files[p]; changed(); } } }, icon('trash', 13)));
      })));
    }
    draw();
    return box;
  }

  function snippets(type) {
    const common = [
      { label: 'Variable', desc: '{{name: hint}}', text: '{{variable: description}}' },
      { label: 'Output format section', desc: 'Ask for a concrete structure', text: '\n# Output format\n- Answer in English.\n- Structure: …\n- Maximum length: …\n' },
      { label: 'Constraints section', desc: 'Limits and rules', text: '\n# Constraints\n- Do not make up data: if information is missing, ask.\n- State assumptions explicitly.\n' },
      { label: 'Example (few-shot)', desc: 'Input → expected output', text: '\n# Example\n**Input:** …\n\n**Expected output:**\n…\n' },
      { label: 'Checklist', desc: 'Checklist', text: '\n- [ ] …\n- [ ] …\n' },
      { label: 'File reference (Copilot)', desc: '#file:ruta', text: '#file:path/to/file' },
      { label: 'Current selection (Copilot)', desc: '{{selection}} → ${selection}', text: '{{selection}}' }
    ];
    if (type === 'agent') common.unshift({ label: 'Agent structure', desc: 'Mission, process, rules, output', text: TEMPLATES.agent });
    if (type === 'skill') common.unshift({ label: 'Skill structure', desc: 'When, procedure, checklist', text: TEMPLATES.skill });
    return common;
  }

  /* Export preview of the current item */
  function exportPreview(item) {
    const lib = { config: S.lib.config, items: [...S.lib.items.filter((i) => !(i.type === item.type && i.id === item.id)), C.normalizeItem(C.clone(Object.assign({}, item, { id: item.id || 'new' }))) ] };
    const id = item.id || 'new';
    const files = [];
    const keep = (arr, pred) => arr.filter(pred).forEach((f) => files.push(f));
    const isMine = (p) => p.includes('/' + id + '.') || p.includes('/' + id + '/') || p.endsWith('/' + id + '.md') || p.includes('/agent-' + id) || p.includes('/skill-' + id);
    if (item.type === 'hook') {
      const mine = (p) => p.includes('/' + id + '.sh');
      keep(C.exportClaude(lib), (f) => f.path === '.claude/settings.json' || mine(f.path));
      keep(C.exportCopilot(lib), (f) => f.path === '.github/hooks/ai-center.json' || mine(f.path));
      keep(C.exportCursor(lib), (f) => f.path === '.cursor/hooks.json' || mine(f.path));
    } else if (item.type === 'instruction' && item.global) {
      keep(C.exportCopilot(lib), (f) => f.path === '.github/copilot-instructions.md');
      keep(C.exportClaude(lib), (f) => f.path === 'CLAUDE.md');
    } else if (item.type === 'mcp') {
      keep(C.exportCopilot(lib), (f) => f.path === '.vscode/mcp.json');
      keep(C.exportClaude(lib), (f) => f.path === '.mcp.json');
    } else {
      keep(C.exportCopilot(lib), (f) => isMine(f.path));
      keep(C.exportClaude(lib), (f) => isMine(f.path));
      keep(C.exportCursor(lib), (f) => isMine(f.path) && !f.path.startsWith('docs/'));
      if (item.type === 'agent') keep(C.exportM365(lib, { allAgents: true }), (f) => isMine(f.path) && f.content);
    }
    const wrap = h('div');
    if (!files.length) { wrap.append(h('div', { class: 'muted' }, 'No export output for this item.')); return wrap; }
    let cur = 0;
    const code = h('pre', { class: 'code-view' });
    const tabs = h('div', { class: 'chips', style: { marginBottom: '10px' } });
    const show = (i) => { cur = i; code.textContent = C.isBinary(files[i].content) ? `(binary file · ${Math.ceil(C.contentSize(files[i].content) / 1024)} KB — copied as is)` : files[i].content; Array.from(tabs.children).forEach((c, j) => c.classList.toggle('accent', j === i)); };
    files.forEach((f, i) => tabs.append(h('span', { class: 'chip mono', style: { cursor: 'pointer' }, onclick: () => show(i) }, f.path)));
    wrap.append(tabs, h('div', { class: 'prompt-box' }, code, h('button', { class: 'btn sm copy', onclick: () => { if (typeof files[cur].content === 'string') copy(files[cur].content); } }, icon('copy', 13), h('span', null, 'Copy'))));
    show(0);
    return wrap;
  }

  /* ======================================================== *
   * Use a prompt (fill in variables and copy)
   * ======================================================== */
  V.usePrompt = function (p) {
    const vars = C.extractVars(p.body).filter((v) => !v.name.includes('.'));
    const last = (V._promptRuns || {})['prompt:' + (p.id || 'draft')];
    const values = Object.assign({}, last && last.values); // keep the values of the last run
    const out = h('pre', { class: 'code-view', style: { maxHeight: '340px' } });
    let flavor = 'filled';
    const upd = () => {
      if (flavor === 'filled') out.textContent = C.render(p.body, values, { fallback: (n, ph) => `[${ph || n}]` });
      else if (flavor === 'copilot') out.textContent = C.convertVars(p.body, 'copilot');
      else if (flavor === 'm365') out.textContent = C.convertVars(C.render(p.body, values), 'm365');
      else if (flavor === 'agent') {
        const a = p.agent ? S.get('agent', p.agent) : null;
        const body = C.render(p.body, values, { fallback: (n, ph) => `[${ph || n}]` });
        out.textContent = a ? `${C.composeAgent(S.lib, a)}\n\n---\n\n${body}` : body;
      }
    };
    const fields = vars.map((v) => {
      const ta = h('textarea', { rows: 2, placeholder: v.placeholder || '', value: values[v.name] || '', oninput: (e) => { values[v.name] = e.target.value; upd(); } });
      const attach = h('button', { class: 'btn ghost sm', title: 'Use the content of files or a folder as the value', onclick: () => menu(attach, [
        { icon: '📄', label: 'File(s)…', onClick: () => attachFiles(false) },
        { icon: '📁', label: 'Folder…', onClick: () => attachFiles(true) }
      ], { align: 'right' }) }, icon('file', 13), h('span', null, 'Attach'));
      const attachFiles = async (folder) => {
        const entries = await AIC.pickLocal({ folder });
        if (!entries.length) return;
        const res = await AIC.readLocalFiles(entries, ['**']);
        if (!res.files.length) { toast('No text files found', 'err'); return; }
        ta.value = C.formatFiles(res.files, res); values[v.name] = ta.value; ta.rows = 8; upd();
        toast(`📎 ${res.files.length} file(s) attached to ${v.name}`, 'ok');
      };
      return h('div', { class: 'field' }, h('div', { class: 'row' }, h('div', { class: 'lbl mono grow' }, v.name), attach), ta);
    });
    const seg = h('div', { class: 'btn-group', style: { marginBottom: '10px' } });
    [['filled', 'Filled in'], ['m365', 'Copilot M365'], ['copilot', 'Copilot (prompt file)'], ['agent', p.agent ? 'With its agent' : 'Plain text']].forEach(([k, l]) => {
      seg.append(h('button', { class: 'btn sm' + (k === flavor ? ' on' : ''), onclick: (e) => { flavor = k; Array.from(seg.children).forEach((c) => c.classList.remove('on')); e.currentTarget.classList.add('on'); upd(); } }, l));
    });
    upd();

    // ---- ▶ Run: send the filled prompt to an AI engine and show the answer here
    const runs = (V._promptRuns = V._promptRuns || {}); // prompt key → last run (survives closing the dialog)
    const key = 'prompt:' + (p.id || 'draft');
    const cfg = AIC.ai.engineConfig();
    if (cfg.provider === 'manual') cfg.provider = 'copilot-cli';
    let allowTools = false;
    const toolsBox = h('div');
    const drawTools = () => {
      toolsBox.innerHTML = '';
      const E = V.AGENT_ENGINES[cfg.provider];
      if (E) toolsBox.append(h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: allowTools, onchange: (e) => { allowTools = e.target.checked; } }),
        `Let ${E.name} edit files and run commands in the working folder of serve`));
    };
    const panel = AIC.ai.enginePanel(cfg);
    panel.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') drawTools(); });
    drawTools();
    const resBox = h('div');
    const runBtn = btn('Run', () => runIt(), { cls: 'primary', icon: 'play' });
    const drawRun = () => {
      resBox.innerHTML = '';
      const r = runs[key];
      if (!r) return;
      r.redraw = drawRun;
      const engine = (AIC.ai.ENGINES.find((x) => x.value === r.engine) || {}).label || r.engine;
      runBtn.disabled = r.state === 'running';
      if (r.state === 'running') {
        resBox.append(h('div', { class: 'callout small' }, h('span', { class: 'spinner' }), h('div', { class: 'grow' }, 'Running with ', h('b', null, engine), '… you can close this dialog: it keeps going and the answer will be here.'),
          btn('Stop', () => r.ctrl.abort(), { cls: 'sm danger', icon: 'stop' })));
        return;
      }
      if (r.state !== 'done') { resBox.append(h('div', { class: 'callout err small' }, r.state === 'cancelled' ? '⏹' : '⛔', h('div', null, r.state === 'cancelled' ? 'Run stopped.' : r.error))); return; }
      resBox.append(h('div', { class: 'row wrap', style: { margin: '6px 0' } }, h('b', null, '✅ Answer'), h('span', { class: 'muted small' }, engine + ' · ' + timeAgo(r.finishedAt)), h('div', { class: 'grow' }),
        btn('Copy', () => copy(r.output), { cls: 'sm', icon: 'copy' }),
        btn('.md', () => AIC.download((p.id || 'prompt') + '-answer.md', r.output), { cls: 'sm', icon: 'download', title: 'Download the answer' })),
      h('div', { class: 'md card card-pad', style: { maxHeight: '420px', overflow: 'auto' }, html: md(r.output) }));
    };
    async function runIt() {
      const missing = vars.filter((v) => !String(values[v.name] || '').trim()).map((v) => v.name);
      if (missing.length && !(await confirmDialog(h('div', null, 'These variables are empty: ', h('b', null, missing.join(', ')), '. Run anyway?'), { ok: 'Run' }))) return;
      const a = p.agent ? S.get('agent', p.agent) : null;
      const user = C.render(p.body, values, { fallback: (n, ph) => `[${ph || n}]` });
      const system = a ? C.composeAgent(S.lib, C.normalizeItem(C.clone(a))) : 'You are an expert assistant. Follow the request precisely and answer in Markdown.';
      const composed = { title: p.name, system, user, full: `${system}\n\n---\n\n${user}`, agent: a ? a.id : null, skills: [], files: [] };
      const r = { state: 'running', engine: cfg.provider, startedAt: new Date().toISOString(), ctrl: new AbortController(), redraw: drawRun, values: Object.assign({}, values) };
      runs[key] = r; drawRun();
      try { r.output = String(await AIC.ai.callEngine(cfg, composed, r.ctrl.signal, { allowTools }) || '').trim(); r.state = 'done'; }
      catch (e) { r.state = e.name === 'AbortError' ? 'cancelled' : 'error'; r.error = e.message; }
      r.finishedAt = new Date().toISOString();
      // History (Runs page, and runs/<id>/ when the folder is connected)
      const run = { format: 'ai-center-run', kind: 'prompt', id: r.startedAt.replace(/[:.]/g, '-') + '-prompt-' + (p.id || 'draft'), prompt: p.id,
        workflow: null, workflowName: '💬 ' + p.name, startedAt: r.startedAt, finishedAt: r.finishedAt, engine: cfg.provider,
        status: r.state === 'done' ? 'completed' : r.state, inputs: Object.assign({}, values), results: {}, final: '',
        steps: [{ nodeId: 'prompt', type: 'step', title: p.name, status: r.state === 'done' ? 'done' : 'error', output: r.output || '', error: r.state === 'error' ? r.error : undefined, prompt: composed, agent: composed.agent }] };
      try { await S.saveRun(run, C.runReport(run, null)); } catch (e) { console.warn(e); }
      if (!resBox.isConnected && r.redraw === drawRun) toast(`💬 ${p.name}: ${r.state === 'done' ? 'answer ready — open Use to see it (also in Runs)' : r.state}`, r.state === 'done' ? 'ok' : 'err', 5000);
      if (r.redraw) r.redraw();
    }
    drawRun();
    const runCard = h('div', { class: 'card card-pad', style: { marginTop: '12px' } },
      h('div', { class: 'row', style: { marginBottom: '8px' } }, h('b', null, '▶ Run with AI'), h('div', { class: 'grow' }), runBtn),
      panel, toolsBox, resBox);

    modal({
      title: p.name, titleIcon: p.icon || '💬', size: 'wide',
      body: h('div', { class: 'grid', style: { gridTemplateColumns: vars.length ? 'minmax(0, 1fr) minmax(0, 1.4fr)' : 'minmax(0, 1fr)', alignItems: 'start' } },
        vars.length ? h('div', null, h('div', { class: 'muted small', style: { marginBottom: '10px' } }, p.description), ...fields) : null,
        h('div', null, seg, out, runCard)),
      foot: (close) => [
        h('span', { class: 'muted small', style: { marginRight: 'auto' } }, 'In Copilot (VS Code) you can also type ', h('code', null, '/' + p.id), ' after exporting.'),
        btn('Open Copilot M365', () => window.open('https://m365.cloud.microsoft/chat', '_blank'), { icon: 'export' }),
        btn('Copy', () => { copy(out.textContent); close(); }, { cls: 'primary', icon: 'copy' })
      ]
    });
  };

  /* ======================================================== *
   * Use / deploy an agent
   * ======================================================== */
  V.useAgent = function (a, anchor) {
    menu(anchor, [
      { icon: '📋', label: 'Copy full system prompt', desc: 'Instructions + skills + knowledge, for any AI', onClick: () => copy(C.composeAgent(S.lib, C.normalizeItem(C.clone(a)))) },
      { icon: '🟦', label: 'Copilot M365 · Agent Builder', desc: 'See the fields to create the agent without code', onClick: () => agentBuilderModal(a) },
      { icon: '📦', label: 'Download M365 package (.zip)', desc: 'manifest + declarativeAgent.json + icons', onClick: () => V.downloadM365Package(a) },
      { icon: '🐙', label: 'Copy .agent.md for GitHub Copilot', desc: '.github/agents/' + a.id + '.agent.md', onClick: () => { const f = C.exportCopilot({ config: S.lib.config, items: [...S.lib.items.filter((i) => !(i.type === 'agent' && i.id === a.id)), C.normalizeItem(C.clone(a))] }).find((x) => x.path === `.github/agents/${a.id}.agent.md`); copy(f ? f.content : ''); } }
    ], { align: 'right' });
  };
  function agentBuilderModal(a) {
    const it = C.normalizeItem(C.clone(a));
    const pkg = C.m365Package(S.lib, it);
    const fieldBox = (title, text) => h('div', { style: { marginBottom: '14px' } }, h('div', { class: 'row', style: { marginBottom: '4px' } }, h('b', null, title), h('span', { class: 'muted small' }, text.length + ' car.'), h('div', { class: 'grow' }), btn('Copy', () => copy(text), { cls: 'sm', icon: 'copy' })), h('pre', { class: 'code-view', style: { maxHeight: '220px' } }, text));
    modal({
      title: 'Create in Copilot M365 (Agent Builder)', titleIcon: '🟦', size: 'wide',
      body: [
        h('div', { class: 'callout info', style: { marginBottom: '14px' } }, 'ℹ️', h('div', null, 'In Microsoft 365 Copilot go to ', h('b', null, 'Agents → Create agent → Configure'), ' and copy each field. Skills and knowledge are included inside the instructions (8000 character limit).')),
        fieldBox('Name', it.name), fieldBox('Description', it.description), fieldBox('Instructions', pkg.declarativeAgent.instructions),
        it.starters.length ? fieldBox('Conversation starters', it.starters.join('\n')) : null,
        (it.sharepointUrls.length || it.capabilities.length) ? h('div', null, h('b', null, 'Knowledge and capabilities'), h('ul', null, ...it.sharepointUrls.map((u) => h('li', null, '📁 ' + u)), ...it.capabilities.map((c) => h('li', null, '✅ ' + label(C.M365_CAPS, c))))) : null
      ],
      foot: (close) => [btn('Download .zip package', () => V.downloadM365Package(a), { icon: 'download' }), btn('Open Copilot M365', () => window.open('https://m365.cloud.microsoft/chat', '_blank'), { cls: 'primary', icon: 'export' }), btn('Close', () => close(), { cls: 'ghost' })]
    });
  }
  V.downloadM365Package = async function (a) {
    const it = C.normalizeItem(C.clone(a));
    const pkg = C.m365Package(S.lib, it);
    const files = [
      { path: 'manifest.json', data: JSON.stringify(pkg.manifest, null, 2) },
      { path: 'declarativeAgent.json', data: JSON.stringify(pkg.declarativeAgent, null, 2) }
    ];
    for (const ic of pkg.icons) files.push({ path: ic.name, data: await AIC.iconPng(ic) });
    AIC.download(`${it.id}-m365-appPackage.zip`, AIC.zip(files));
    toast('Package downloaded: upload it as a custom app or open it with Agents Toolkit', 'ok', 4000);
  };
})();
