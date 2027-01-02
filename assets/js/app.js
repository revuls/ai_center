/* AI Center · app.js — shell, navigation, command palette */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, icon, btn, $, toast, modal, menu } = AIC;
  const C = AIC.core;
  const S = AIC.store;
  AIC.views = AIC.views || {};

  const app = {
    cleanup: null,
    dirty: null,          // function → true if the view has unsaved changes
    suppressHash: false,
    lastHash: location.hash,

    async start() {
      this.applyTheme();
      this.renderShell();
      S.on((what) => { this.renderNav(); this.renderBanner(); if (what === 'load') { this.renderTopbar(); this.route(); } });
      window.addEventListener('hashchange', () => this.onHash());
      window.addEventListener('beforeunload', (e) => {
        const runs = AIC.views.runningCount ? AIC.views.runningCount() : 0;
        if ((this.dirty && this.dirty()) || runs) { e.preventDefault(); e.returnValue = ''; }
      });
      document.addEventListener('keydown', (e) => {
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); this.palette(); }
      });
      await S.init();
      if (location.protocol.startsWith('http')) AIC.views.loadReviews();
    },

    /* ---------- Theme ---------- */
    applyTheme() {
      const t = S.prefs.theme;
      if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
      else delete document.documentElement.dataset.theme;
    },
    toggleTheme() {
      const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
      S.prefs.theme = dark ? 'light' : 'dark'; S.savePrefs(); this.applyTheme(); this.renderTopbar();
    },

    /* ---------- Shell ---------- */
    renderShell() {
      const root = $('#app');
      root.innerHTML = '';
      this.el = {
        nav: h('nav', { class: 'nav' }),
        storage: h('div', { class: 'storage' }),
        banner: h('div'),
        topbar: h('header', { class: 'topbar' }),
        view: h('div', { class: 'view', id: 'view' })
      };
      root.appendChild(h('div', { class: 'app', id: 'shell' },
        h('aside', { class: 'sidebar' },
          h('div', { class: 'brand', onclick: () => this.go('#/') },
            h('div', { class: 'brand-logo' }, 'AI'),
            h('div', null, h('div', { class: 'brand-name' }, 'AI Center'), h('div', { class: 'brand-sub', id: 'ws-name' }, S.lib.config.workspace))),
          this.el.nav, this.el.storage),
        h('main', { class: 'main' }, this.el.banner, this.el.topbar, this.el.view)));
      this.renderNav(); this.renderTopbar(); this.renderBanner();
    },
    renderNav() {
      const nav = this.el.nav; nav.innerHTML = '';
      const cur = location.hash || '#/';
      const link = (href, ico, label, count, color) => h('a', { href, class: (cur === href || (href !== '#/' && cur.startsWith(href + '/')) || (href !== '#/' && cur === href)) ? 'active' : '' },
        color ? h('span', { class: 'dot', style: { background: color } }) : h('span', { class: 'nav-ico' }, typeof ico === 'string' && ico.length < 4 ? ico : icon(ico)),
        h('span', null, label), count !== undefined ? h('span', { class: 'count' }, count) : null);
      const favs = S.prefs.favorites.filter((k) => S.lib.items.some((i) => S.keyOf(i) === k)).length;
      nav.append(
        link('#/', 'home', 'Home'),
        link('#/library/favs', 'star', 'Favorites', favs || undefined),
        link('#/library/all', 'layout', 'All', S.lib.items.length),
        h('div', { class: 'nav-section' }, 'Library'),
        ...C.TYPE_ORDER.map((t) => link('#/library/' + t, C.TYPES[t].icon, C.TYPES[t].label, S.all(t).length)),
        h('div', { class: 'nav-section' }, 'Run and share'),
        link('#/runs', 'play', 'Runs', ((AIC.views.runningCount ? AIC.views.runningCount() : 0) + AIC.views.reviewCount()) || undefined),
        link('#/schedules', '⏰', 'Schedules'),
        link('#/export', 'export', 'Export to AIs'),
        link('#/health', 'pulse', 'Health', (() => { const n = S.issues().filter((i) => i.level === 'error').length; return n || undefined; })()),
        h('div', { class: 'nav-section' }, 'Help'),
        link('#/guide', 'book', 'Guide and best practices'),
        link('#/settings', 'settings', 'Settings')
      );
      const wsn = $('#ws-name'); if (wsn) wsn.textContent = S.lib.config.workspace;
      // storage
      const st = this.el.storage; st.innerHTML = '';
      st.className = 'storage' + (S.mode === 'folder' ? ' connected' : '');
      if (S.mode === 'folder') {
        st.append(h('div', { class: 'st-title' }, h('span', { class: 'st-dot' }), 'Folder connected'),
          h('div', { class: 'st-desc' }, '📁 ', S.rootDir.name, S.rootDir !== S.libDir ? ' / library' : '', ' · auto-saved to files'),
          h('div', { class: 'row' }, btn('Reload', () => S.refresh().then(() => toast('Reloaded from disk')), { cls: 'sm', icon: 'refresh' }), btn('Disconnect', () => S.disconnect(), { cls: 'sm ghost' })));
      } else {
        const n = S.localChanges();
        st.append(h('div', { class: 'st-title' }, h('span', { class: 'st-dot' }), S.pendingReconnect ? 'Folder without permission' : 'Read-only mode (bundle)'),
          h('div', { class: 'st-desc' }, S.pendingReconnect ? `Click to reconnect «${S.pendingReconnect.name}».` : (n ? `${n} change(s) only in this browser.` : 'Connect the framework folder to save to files.')),
          S.fsSupported
            ? btn(S.pendingReconnect ? 'Reconnect folder' : 'Connect folder', () => this.connect(), { cls: 'sm primary', icon: 'folder' })
            : h('div', { class: 'small muted' }, '⚠ This browser cannot write to folders: use Chrome/Edge or export as ZIP.'));
      }
    },
    renderTopbar() {
      const tb = this.el.topbar; tb.innerHTML = '';
      const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
      const project = S.project;
      const picker = h('select', { class: 'project-select' + (project ? ' on' : ''), title: 'Whose pieces to show', 'aria-label': 'Project', onchange: (e) => { if (e.target.value === '+') { this.renderTopbar(); this.newProject(); } else this.selectProject(e.target.value); } },
        h('option', { value: '', selected: !project }, '📚 Whole library'),
        h('optgroup', { label: 'Projects' }, ...S.projects.map((p) => h('option', { value: p.id, selected: p === project }, '👥 ' + p.name + (p.problem ? ' ⚠' : ''))),
          h('option', { value: '+' }, '➕ New project…')));
      tb.append(...[
        h('button', { class: 'btn ghost icon', style: { display: window.innerWidth < 820 ? '' : 'none' }, onclick: () => $('#shell').classList.toggle('nav-open') }, icon('menu')),
        picker,
        h('button', { class: 'search-btn', onclick: () => this.palette() }, icon('search'), h('span', null, 'Search prompts, agents, workflows… or actions'), h('kbd', null, navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl K')),
        h('div', { class: 'spacer' }),
        project ? null : h('button', { class: 'btn primary', onclick: (e) => this.newMenu(e.currentTarget) }, icon('plus'), h('span', null, 'New'), icon('chevron', 14)),
        h('button', { class: 'btn ghost icon', title: 'Toggle theme', onclick: () => this.toggleTheme() }, icon(dark ? 'sun' : 'moon'))
      ].filter(Boolean));
    },
    renderBanner() {
      const b = this.el.banner; b.innerHTML = '';
      const p = S.project;
      if (p) b.append(h('div', { class: 'banner project' }, '👥', h('span', null, h('b', null, p.name), ` · ${S.lib.items.length} of ${S.common.items.length} items`, p.area ? ' · ' + p.area : '', p.owners.length ? ' · ' + p.owners.join(', ') : '',
        h('span', { class: 'muted' }, ' · pieces are read-only here; its own are in '), h('code', null, `projects/${p.id}/`)),
        btn('Edit project', () => this.editProject(), { cls: 'sm', icon: 'edit' }),
        btn('Whole library', () => this.selectProject(''), { cls: 'sm' })));
      if (S.mode !== 'folder' && S.localChanges()) {
        b.append(h('div', { class: 'banner' }, '💾', h('span', null, `You have ${S.localChanges()} change(s) saved only in this browser.`),
          S.fsSupported ? btn('Save to folder', () => this.connect(), { cls: 'sm primary', icon: 'folder' }) : null,
          btn('Download library ZIP', () => AIC.views.downloadLibraryZip(), { cls: 'sm', icon: 'download' })));
      }
    },
    async selectProject(id) {
      if (id === (S.project ? S.project.id : '')) return;
      const stay = () => this.renderTopbar(); // puts the selector back
      // A run belongs to the pieces it started with
      if (AIC.views.runningCount()) { toast('A workflow is running. Wait for it or stop it before changing project.', 'err', 5000); return stay(); }
      if (this.dirty && this.dirty() && !(await AIC.confirmDialog('There are unsaved changes. Leave anyway?', { title: 'Unsaved changes', ok: 'Leave without saving', danger: true }))) return stay();
      this.dirty = null;
      AIC.views.clearRuns();
      S.setProject(id);
      // The open item may not exist in the new selection
      const [view, a, b] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
      const key = view === 'item' ? [a, b] : view === 'workflow' || view === 'run' ? ['workflow', a] : null;
      if (key && a !== 'new' && !S.get(key[0], key[1])) this.go('#/library/' + key[0]);
    },
    async newProject() {
      const p = await AIC.views.projectDialog();
      if (!p) return;
      toast(`👥 Created projects/${p.id}/project.json`, 'ok', 4000);
      this.renderTopbar();
      await this.selectProject(p.id);
      if (S.project === p) this.go('#/library/all');
    },
    async editProject() {
      const p = S.project;
      if (p.problem) { toast(`projects/${p.id}: ${p.problem} Fix the file by hand first.`, 'err', 6000); return; }
      // A run belongs to the pieces it started with
      if (AIC.views.runningCount()) { toast('A workflow is running. Wait for it or stop it before editing the project.', 'err', 5000); return; }
      if (await AIC.views.projectDialog(p)) toast(`👥 Saved projects/${p.id}/project.json`, 'ok', 4000);
    },
    /** Views that write in the common library, or that only know it, are not offered inside a project. */
    notInProject(root, what) {
      root.append(h('div', { class: 'page' }, h('div', { class: 'card empty' }, h('div', { class: 'e-ico' }, '👥'), h('div', null, `${what} with «${S.project.name}» selected: the pieces of a project are read-only in the app for now.`),
        h('div', { style: { marginTop: '12px' } }, btn('Switch to the whole library', () => this.selectProject(''), { cls: 'primary' })))));
    },
    async connect() {
      try { S.pendingReconnect ? await S.reconnect() : await S.connectFolder(); toast('Folder connected: changes are saved to files', 'ok'); }
      catch (e) { if (e.name !== 'AbortError') toast(e.message, 'err', 5000); }
    },
    newMenu(anchor) {
      menu(anchor, [
        ...C.TYPE_ORDER.map((t) => ({ icon: C.TYPES[t].icon, label: C.TYPES[t].singular, desc: C.TYPES[t].help.split('.')[0], onClick: () => this.go(t === 'workflow' ? '#/workflow/new' : '#/new/' + t) })),
        '-',
        { icon: '👥', label: 'Project', desc: 'The pieces one squad uses', onClick: () => this.newProject() },
        { icon: 'upload', label: 'Import files…', desc: '.md, .json, SKILL.md, bundle or backup', onClick: () => AIC.views.importDialog() }
      ], { align: 'right' });
    },

    /* ---------- Router ---------- */
    go(hash) { if (location.hash === hash) this.route(); else location.hash = hash; },
    async onHash() {
      if (this.suppressHash) { this.suppressHash = false; return; }
      if (this.dirty && this.dirty()) {
        const ok = await AIC.confirmDialog('There are unsaved changes. Leave anyway?', { title: 'Unsaved changes', ok: 'Leave without saving', danger: true });
        if (!ok) { this.suppressHash = true; location.hash = this.lastHash; return; }
      }
      this.route();
    },
    route() {
      const hash = location.hash || '#/';
      this.lastHash = hash;
      const parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
      if (this.cleanup) { try { this.cleanup(); } catch (e) { /* */ } this.cleanup = null; }
      this.dirty = null;
      document.querySelectorAll('.popover').forEach((p) => p.remove());
      $('#shell') && $('#shell').classList.remove('nav-open');
      const v = this.el.view; v.innerHTML = ''; v.scrollTop = 0;
      v.style.overflow = '';
      const V = AIC.views;
      let r;
      const blocked = !S.project ? '' : parts[0] === 'new' || (parts[0] === 'workflow' && (parts[1] || 'new') === 'new') ? 'You cannot create items' : parts[0] === 'evals' ? 'You cannot evaluate skills' : parts[0] === 'schedules' ? 'You cannot manage schedules' : '';
      try {
        if (blocked) this.notInProject(v, blocked);
        else switch (parts[0]) {
          case '': r = V.dashboard(v); break;
          case 'library': r = V.list(v, parts[1] || 'all'); break;
          case 'item': r = V.editor(v, parts[1], parts[2]); break;
          case 'new': r = V.editor(v, parts[1], null, parts[2]); break;
          case 'workflow': v.style.overflow = 'hidden'; r = V.workflow(v, parts[1]); break;
          case 'run': r = V.runner(v, parts[1], parts[2]); break;
          case 'evals': r = V.skillEvals(v, parts[1]); break;
          case 'schedules': r = V.schedules(v); break;
          case 'runs': r = V.runs(v); break;
          case 'export': r = V.exporter(v); break;
          case 'health': r = V.health(v); break;
          case 'settings': r = V.settings(v); break;
          case 'guide': r = V.guide(v, parts[1]); break;
          default: r = V.dashboard(v);
        }
      } catch (e) {
        console.error(e);
        v.append(h('div', { class: 'page' }, h('div', { class: 'callout err' }, '⚠ ', h('div', null, h('b', null, 'Error displaying the view. '), e.message))));
      }
      if (typeof r === 'function') this.cleanup = r;
      this.renderNav();
    },
    openItem(it) {
      S.touch(it);
      this.go(it.type === 'workflow' ? '#/workflow/' + encodeURIComponent(it.id) : `#/item/${it.type}/${encodeURIComponent(it.id)}`);
    },

    /* ---------- Command palette ---------- */
    palette() {
      if (document.querySelector('.palette')) return;
      const inp = h('input', { type: 'text', placeholder: 'Type to search… (↑↓ to move, Enter to open)', autofocus: true });
      const results = h('div', { class: 'results' });
      const actions = [
        ...(S.project ? [] : C.TYPE_ORDER).map((t) => ({ label: 'New ' + C.TYPES[t].singular.toLowerCase(), ico: C.TYPES[t].icon, run: () => this.go(t === 'workflow' ? '#/workflow/new' : '#/new/' + t) })),
        { label: 'New project', ico: '👥', run: () => this.newProject() },
        ...(S.project ? [{ label: 'Edit project ' + S.project.name, ico: '👥', run: () => this.editProject() }] : []),
        { label: 'Export to GitHub Copilot / M365 / Claude…', ico: '📦', run: () => this.go('#/export') },
        { label: 'Check library health', ico: '🩺', run: () => this.go('#/health') },
        { label: 'View runs', ico: '▶️', run: () => this.go('#/runs') },
        { label: 'Schedules', ico: '⏰', run: () => this.go('#/schedules') },
        ...(S.project ? [] : [{ label: 'Import files', ico: '📥', run: () => AIC.views.importDialog() }]),
        ...[null, ...S.projects].filter((p) => p !== S.project && (p || S.project)).map((p) => ({ label: p ? 'Show project: ' + p.name : 'Show the whole library', ico: p ? '👥' : '📚', run: () => this.selectProject(p ? p.id : '') })),
        { label: S.mode === 'folder' ? 'Reload from disk' : 'Connect folder', ico: '📁', run: () => S.mode === 'folder' ? S.refresh() : this.connect() },
        { label: 'Toggle light/dark theme', ico: '🌓', run: () => this.toggleTheme() },
        { label: 'Guide and best practices', ico: '📖', run: () => this.go('#/guide') },
        { label: 'Settings', ico: '⚙️', run: () => this.go('#/settings') }
      ];
      let sel = 0; let flat = [];
      const draw = () => {
        const q = C.norm(inp.value);
        const score = (it) => {
          const hay = C.norm([it.name, it.id, it.description, it.author, it.area, ...(it.tags || [])].join(' '));
          if (!q) return 1;
          if (C.norm(it.name).startsWith(q)) return 3;
          if (C.norm(it.name).includes(q)) return 2;
          return q.split(/\s+/).every((w) => hay.includes(w)) ? 1 : 0;
        };
        const items = S.lib.items.map((it) => ({ it, s: score(it) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, q ? 30 : 8).map((x) => x.it);
        const acts = actions.filter((a) => !q || C.norm(a.label).includes(q)).slice(0, q ? 6 : 5);
        flat = [...items.map((it) => ({ label: it.name, ico: it.icon || C.TYPES[it.type].icon, sub: C.TYPES[it.type].singular + ' · ' + it.description, run: () => this.openItem(it) })), ...acts];
        sel = Math.min(sel, Math.max(0, flat.length - 1));
        results.innerHTML = '';
        let i = 0;
        const row = (x) => {
          const idx = i++;
          return h('button', { class: 'menu-item' + (idx === sel ? ' sel' : ''), onmouseenter: () => { sel = idx; mark(); }, onclick: () => { m.close(); x.run(); } },
            h('span', { style: { width: '22px', textAlign: 'center', fontSize: '16px' } }, x.ico),
            h('div', { class: 'grow' }, h('div', null, x.label), x.sub ? h('div', { class: 'mi-desc', style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, x.sub) : null));
        };
        if (items.length) results.append(h('div', { class: 'group' }, q ? 'Results' : 'Recent and featured'), ...flat.slice(0, items.length).map(row));
        if (acts.length) results.append(h('div', { class: 'group' }, 'Actions'), ...flat.slice(items.length).map(row));
        if (!flat.length) results.append(h('div', { class: 'empty' }, 'No results for «' + inp.value + '»'));
      };
      const mark = () => Array.from(results.querySelectorAll('.menu-item')).forEach((el, i) => el.classList.toggle('sel', i === sel));
      inp.addEventListener('input', () => { sel = 0; draw(); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(flat.length - 1, sel + 1); mark(); results.querySelectorAll('.menu-item')[sel]?.scrollIntoView({ block: 'nearest' }); }
        if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); results.querySelectorAll('.menu-item')[sel]?.scrollIntoView({ block: 'nearest' }); }
        if (e.key === 'Enter' && flat[sel]) { e.preventDefault(); m.close(); flat[sel].run(); }
      });
      const m = modal({ body: [inp, results], size: 'palette' });
      m.el.classList.add('palette');
      m.body.style.padding = '0';
      draw();
    }
  };

  AIC.app = app;
  document.addEventListener('DOMContentLoaded', () => app.start().catch((e) => { console.error(e); toast('Error on startup: ' + e.message, 'err', 6000); }));
})();
