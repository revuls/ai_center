/* AI Center · store.js — state and 100% file-based persistence
 *
 * Modes:
 *  - folder : folder connected through the File System Access API (Chrome/Edge). Reads and writes the
 *             .md/.json files in /library and regenerates library/library.bundle.js on every change.
 *  - bundle : no folder connected. library/library.bundle.js is loaded (works with a double click, file://).
 *             Changes are kept as drafts in this browser until you connect the folder
 *             or download a ZIP.
 */
(function () {
  'use strict';
  const AIC = (window.AIC = window.AIC || {});
  const C = AIC.core;

  /* ---------- Minimal IndexedDB (folder handles and runs) ---------- */
  const idb = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res, rej) => {
        let req;
        try { req = indexedDB.open('ai-center', 2); } catch (e) { return rej(e); }
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          if (!db.objectStoreNames.contains('runs')) db.createObjectStore('runs', { keyPath: 'id' });
        };
        req.onsuccess = () => { this.db = req.result; res(this.db); };
        req.onerror = () => rej(req.error);
      });
    },
    async tx(store, mode, fn) {
      const db = await this.open();
      return new Promise((res, rej) => {
        const t = db.transaction(store, mode); const s = t.objectStore(store);
        const r = fn(s);
        t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
        t.onerror = () => rej(t.error);
      });
    },
    get(k) { return this.tx('kv', 'readonly', (s) => s.get(k)).catch(() => undefined); },
    set(k, v) { return this.tx('kv', 'readwrite', (s) => s.put(v, k)).catch(() => undefined); },
    del(k) { return this.tx('kv', 'readwrite', (s) => s.delete(k)).catch(() => undefined); },
    putRun(r) { return this.tx('runs', 'readwrite', (s) => s.put(r)).catch(() => undefined); },
    delRun(id) { return this.tx('runs', 'readwrite', (s) => s.delete(id)).catch(() => undefined); },
    runs() { return this.tx('runs', 'readonly', (s) => s.getAll()).catch(() => []); }
  };

  /* ---------- Preferences (per user/browser) ---------- */
  const PREFS_KEY = 'aic.prefs';
  const OVERLAY_KEY = 'aic.overlay';
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  const prefs = Object.assign({ theme: 'auto', favorites: [], recent: [], author: '', area: '', project: '', llm: { provider: 'manual', model: '', baseUrl: '', apiKey: '', remember: false }, view: 'grid' }, ls.get(PREFS_KEY, {}));
  function savePrefs() {
    const copy = JSON.parse(JSON.stringify(prefs));
    if (!copy.llm.remember) copy.llm.apiKey = '';
    ls.set(PREFS_KEY, copy);
  }

  const TEXT_EXT = /\.(md|mdc|markdown|txt|json|ya?ml|js|mjs|cjs|ts|py|sh|ps1|bat|csv|html|css|xml|toml|ini|sql|rb|go|java|cs|env\.example)$/i;
  const keyOf = (it) => it.type + ':' + it.id;

  const store = {
    common: { config: Object.assign({}, C.DEFAULT_CONFIG), items: [] }, // the files of /library: the only thing this app writes
    projects: [],       // squads, read from /projects (next to /library) or from the bundle
    /** What the views show: the common library or, with a project selected, what that project sees (read-only). */
    get lib() {
      const p = this.project;
      if (!p) return this.common;
      const v = this._view;
      if (!v || v.common !== this.common || v.config !== this.common.config || v.project !== p) this._view = { common: this.common, config: this.common.config, project: p, lib: C.projectLib(this.common, p) };
      return this._view.lib;
    },
    get project() { return this.projects.find((p) => p.id === prefs.project) || null; },
    setProject(id) { this._view = null; prefs.project = id || ''; savePrefs(); this.emit('load'); },
    assertWritable() { if (this.project) throw new Error(`«${this.project.name}» is read-only in the app. Choose «Whole library» to edit the common items, or edit the files in projects/${this.project.id}/.`); },
    /** Creates projects/<id>/project.json in the connected folder or, without one, through the local server. */
    async createProject(data) {
      const p = C.newProject(data);
      if (this.projects.some((x) => x.id === p.id)) throw new Error('Already exists: projects/' + p.id);
      const errors = C.lintProject(this.common, p).filter((i) => i.level === 'error');
      if (errors.length) throw new Error(errors.map((i) => i.msg).join(' '));
      const inFolder = this.mode === 'folder' && this.rootDir !== this.libDir;
      if (inFolder) {
        const dir = await this.rootDir.getDirectoryHandle('projects', { create: true });
        // Somebody may have created it after this page was loaded
        if (await hasAny(dir, [p.id])) throw new Error(`Already exists: projects/${p.id}. Reload to see it.`);
        for (const f of C.projectToFiles(p)) await writeFile(dir, p.id + '/' + f.path, f.content);
      } else {
        await askServer('/api/projects', data);
      }
      this.projects = [...this.projects, p].sort((a, b) => (a.id < b.id ? -1 : 1));
      if (window.AIC_BUNDLE) window.AIC_BUNDLE.projects = this.projects.map((x) => ({ id: x.id, files: C.projectToFiles(x) }));
      if (inFolder) await this.writeBundle();
      return p;
    },
    /** Changes the project.json of the selected project. `base`: its text when the form was opened. */
    async editProject(data, base) {
      const id = this.project.id;
      if (this.mode === 'folder' && this.rootDir !== this.libDir) {
        // Decide with what is on disk now, not with what this page loaded
        const project = (await this.readProjects()).find((p) => p.id === id);
        if (!project) throw new Error(`projects/${id} no longer exists. Reload to see it.`);
        const manifest = C.editProject(C.libraryFromFiles(await readTree(this.libDir, '')), project, data, base);
        await writeFile(this.rootDir, `projects/${id}/project.json`, manifest);
        await this.refresh();
        await this.writeBundle();
      } else {
        await askServer('/api/projects/edit', { project: id, base, data });
        await this.reloadBundle();
      }
    },
    /** After a change made by the local server. */
    async reloadBundle() {
      const r = await fetch('/library/library.bundle.js', { cache: 'no-store' });
      window.AIC_BUNDLE = C.parseBundle(await r.text());
      this.loadFromBundle();
      this.emit('load');
    },
    /** What sharing an own item of the selected project would do. */
    planShare(key) { return C.planShare(this.common, this.projects, this.project.id, key); },
    /** Moves an own item of the selected project to library/. `notes`: what the person was told before confirming. */
    async shareItem(key, notes) {
      const id = this.project.id;
      if (this.mode === 'folder' && this.rootDir !== this.libDir) {
        // Decide with what is on disk now, not with what this page loaded
        const plan = C.planShare(C.libraryFromFiles(await readTree(this.libDir, '')), await this.readProjects(), id, key);
        if (plan.blockers.length) throw new Error(plan.blockers.join(' '));
        if (JSON.stringify(plan.notes) !== JSON.stringify(notes)) throw new Error('The files have changed since they were loaded. Reload and try again.');
        const parts = C.pathFor(plan.item).split('/');
        if (plan.item.type === 'skill') parts.pop();
        const [folder, name] = parts;
        const projectDir = await (await this.rootDir.getDirectoryHandle('projects')).getDirectoryHandle(id);
        const from = await projectDir.getDirectoryHandle(folder).catch(() => null);
        if (!from || !(await hasAny(from, [name]))) throw new Error(`projects/${id}/${folder}/${name} not found: the item is in another subfolder. Move it by hand.`);
        const to = await this.libDir.getDirectoryHandle(folder, { create: true });
        if (await hasAny(to, [name])) throw new Error(`Already exists: library/${folder}/${name}`);
        // The original is deleted last: if something fails before, nothing is lost
        try {
          await copyEntry(from, to, name);
          await writeFile(projectDir, 'project.json', plan.manifest);
        } catch (e) { await to.removeEntry(name, { recursive: true }).catch(() => {}); throw e; }
        await from.removeEntry(name, { recursive: true });
        await this.refresh();
        await this.writeBundle();
      } else {
        await askServer('/api/projects/share', { project: id, key, notes });
        await this.reloadBundle();
      }
    },
    /** Problems of what is being shown. */
    issues() { return this.project ? C.lintProject(this.common, this.project) : C.lint(this.common); },
    /** File of an item, relative to the AI Center folder. */
    fileOf(it) { return (it._project ? 'projects/' + it._project : 'library') + '/' + C.pathFor(it); },
    mode: 'bundle',
    rootDir: null,      // folder chosen by the user
    libDir: null,       // /library folder
    overlay: ls.get(OVERLAY_KEY, { items: {}, deleted: [] }),
    bundleInfo: null,
    pendingReconnect: null,
    prefs, savePrefs, idb,
    listeners: new Set(),
    fsSupported: typeof window.showDirectoryPicker === 'function',

    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
    emit(what) { Array.from(this.listeners).forEach((fn) => { try { fn(what); } catch (e) { console.error(e); } }); },

    /* ---------- Loading ---------- */
    async init() {
      this.loadFromBundle();
      if (this.fsSupported) {
        const handle = await idb.get('rootDir');
        if (handle) {
          try {
            const perm = await handle.queryPermission({ mode: 'readwrite' });
            if (perm === 'granted') { await this.useRoot(handle, { silent: true }); return; }
            this.pendingReconnect = handle;
          } catch (e) { /* invalid handle */ }
        }
      }
      this.emit('load');
    },
    loadFromBundle() {
      const b = window.AIC_BUNDLE;
      let lib = { config: Object.assign({}, C.DEFAULT_CONFIG), items: [] };
      if (b && Array.isArray(b.files)) { lib = C.libraryFromFiles(b.files); this.bundleInfo = { generatedAt: b.generatedAt, count: b.files.length }; }
      // apply local drafts
      const del = new Set(this.overlay.deleted || []);
      lib.items = lib.items.filter((i) => !del.has(keyOf(i)));
      Object.values(this.overlay.items || {}).forEach((it) => {
        const n = C.normalizeItem(it);
        const idx = lib.items.findIndex((x) => keyOf(x) === keyOf(n));
        if (idx >= 0) lib.items[idx] = n; else lib.items.push(n);
      });
      if (this.overlay.config) lib.config = Object.assign(lib.config, this.overlay.config);
      this.projects = bundleProjects();
      this.common = lib;
      this.mode = 'bundle';
    },
    localChanges() { return Object.keys(this.overlay.items || {}).length + (this.overlay.deleted || []).length + (this.overlay.config ? 1 : 0); },
    saveOverlay() { ls.set(OVERLAY_KEY, this.overlay); },
    clearOverlay() { this.overlay = { items: {}, deleted: [] }; this.saveOverlay(); },

    /* ---------- Folder ---------- */
    async connectFolder() {
      if (!this.fsSupported) throw new Error('Your browser cannot write to folders. Use Chrome or Edge (or download a ZIP).');
      const handle = await window.showDirectoryPicker({ id: 'ai-center', mode: 'readwrite' });
      await this.useRoot(handle);
    },
    async reconnect() {
      const h = this.pendingReconnect;
      if (!h) return this.connectFolder();
      const perm = await h.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') throw new Error('Permission denied');
      this.pendingReconnect = null;
      await this.useRoot(h);
    },
    async disconnect() {
      await idb.del('rootDir');
      this.rootDir = this.libDir = null;
      this.loadFromBundle();
      this.emit('load');
    },
    async useRoot(handle, opts) {
      opts = opts || {};
      let libDir = null; let root = handle;
      try { libDir = await handle.getDirectoryHandle('library'); } catch (e) { /* does not exist */ }
      if (!libDir) {
        const looksLikeLib = await hasAny(handle, ['ai-center.json', 'agents', 'prompts', 'workflows', 'skills']);
        if (looksLikeLib && handle.name === 'library') { libDir = handle; root = handle; }
        else {
          libDir = await handle.getDirectoryHandle('library', { create: true });
          if (!opts.silent) AIC.toast && AIC.toast('Created the library/ folder in «' + handle.name + '»');
        }
      }
      this.rootDir = root; this.libDir = libDir;
      await idb.set('rootDir', handle);
      const files = await readTree(libDir, '');
      const lib = C.libraryFromFiles(files);
      const hadChanges = this.localChanges();
      const wasEmpty = !lib.items.length;
      const projects = await this.readProjects();
      const previous = this.common;
      this.common = lib;
      this.mode = 'folder';
      if (!wasEmpty || projects.length) this.projects = projects;
      if (wasEmpty && previous.items.length) {
        // new folder → seed it with what we had (bundle + drafts)
        this.common = { config: previous.config, items: previous.items };
        await this.writeAll();
        this.clearOverlay();
        AIC.toast && AIC.toast('Library initialized in the folder (' + previous.items.length + ' items)', 'ok');
      } else if (hadChanges && !opts.silent) {
        const ok = await AIC.confirmDialog(`You have ${hadChanges} change(s) saved only in this browser. Write them to the folder now?`, { title: 'Local drafts', ok: 'Save to files' });
        if (ok) {
          for (const it of Object.values(this.overlay.items)) await this.save(C.normalizeItem(it), null, { quiet: true, drafts: true });
          for (const k of this.overlay.deleted) { const [type, id] = k.split(':'); const it = this.common.items.find((i) => i.type === type && i.id === id); if (it) await this.remove(it, { quiet: true, drafts: true }); }
          if (this.overlay.config) await this.saveConfig(Object.assign(this.common.config, this.overlay.config));
        }
        this.clearOverlay();
      }
      await this.writeBundle();
      this.emit('load');
    },
    /** Projects of the connected folder. If library/ itself was picked, its sibling cannot be read: keep the ones of the bundle. */
    async readProjects() {
      if (this.rootDir === this.libDir) return bundleProjects();
      let dir; try { dir = await this.rootDir.getDirectoryHandle('projects'); } catch (e) { return []; }
      const out = [];
      for await (const [name, hd] of dir.entries()) if (hd.kind === 'directory' && !name.startsWith('.')) out.push(C.projectFromFiles(name, await readTree(hd, '')));
      return out.sort((a, b) => (a.id < b.id ? -1 : 1));
    },
    async refresh() {
      if (this.mode !== 'folder') { this.loadFromBundle(); this.emit('load'); return; }
      const files = await readTree(this.libDir, '');
      this.projects = await this.readProjects();
      this.common = C.libraryFromFiles(files);
      this.emit('load');
    },

    /* ---------- Queries ---------- */
    all(type) { return type ? this.lib.items.filter((i) => i.type === type) : this.lib.items; },
    get(type, id) { return this.lib.items.find((i) => i.type === type && i.id === id) || null; },
    index() { return C.indexLib(this.lib); },
    uniqueId(type, base, except) {
      let id = C.slugify(base); let n = 2;
      while (this.common.items.some((i) => i.type === type && i.id === id && i !== except)) id = C.slugify(base) + '-' + n++;
      return id;
    },

    /* ---------- Writing ---------- */
    /** A copy belongs to whoever makes it, not to the author of the original. */
    claim(item) {
      if (prefs.author || prefs.area) { item.author = prefs.author; item.area = prefs.area; }
      return item;
    },
    async save(item, prevKey, opts) {
      opts = opts || {};
      if (!opts.drafts) this.assertWritable();
      item.updated = C.today();
      // Only for items nobody owns yet: editing someone else's item must not reassign its Tribe/Area
      if (!item.author && prefs.author) { item.author = prefs.author; if (!item.area) item.area = prefs.area; }
      C.normalizeItem(item);
      const key = keyOf(item);
      const prev = prevKey && prevKey !== key ? this.common.items.find((i) => keyOf(i) === prevKey) : null;
      const before = this.common.items.find((i) => keyOf(i) === (prevKey || key));
      const oldFiles = before && before.type === 'skill' && before.id === item.id ? Object.keys(before._files || {}) : [];
      const idx = this.common.items.findIndex((i) => keyOf(i) === (prevKey || key));
      if (idx >= 0) this.common.items[idx] = item; else this.common.items.push(item);
      if (prev && prev !== item) this.common.items = this.common.items.filter((i) => i !== prev);
      if (this.mode === 'folder') {
        if (prevKey && prevKey !== key) await this.deleteFiles(prevKey);
        await writeFile(this.libDir, C.pathFor(item), C.itemToFile(item).content);
        if (item.type === 'skill') {
          for (const r of Object.keys(item._files || {})) await writeFile(this.libDir, `skills/${item.id}/${r}`, item._files[r]);
          for (const r of oldFiles) if (!(item._files && r in item._files)) await removeFile(this.libDir, `skills/${item.id}/${r}`);
        }
        this.scheduleBundle();
      } else {
        if (prevKey && prevKey !== key) { delete this.overlay.items[prevKey]; this.overlay.deleted = C.uniq([...(this.overlay.deleted || []), prevKey]); }
        this.overlay.items[key] = stripRuntime(item);
        this.overlay.deleted = (this.overlay.deleted || []).filter((k) => k !== key);
        this.saveOverlay();
      }
      if (!opts.quiet) this.emit('change');
      return item;
    },
    async remove(item, opts) {
      if (!opts || !opts.drafts) this.assertWritable();
      const key = keyOf(item);
      this.common.items = this.common.items.filter((i) => keyOf(i) !== key);
      if (this.mode === 'folder') { await this.deleteFiles(key); this.scheduleBundle(); }
      else { delete this.overlay.items[key]; this.overlay.deleted = C.uniq([...(this.overlay.deleted || []), key]); this.saveOverlay(); }
      prefs.favorites = prefs.favorites.filter((k) => k !== key); savePrefs();
      if (!opts || !opts.quiet) this.emit('change');
    },
    async deleteFiles(key) {
      const [type, id] = key.split(':');
      try {
        if (type === 'skill') { const d = await this.libDir.getDirectoryHandle('skills'); await d.removeEntry(id, { recursive: true }); }
        else {
          const p = C.pathFor({ type, id }).split('/');
          let d = this.libDir;
          for (const part of p.slice(0, -1)) d = await d.getDirectoryHandle(part);
          await d.removeEntry(p[p.length - 1]);
        }
      } catch (e) { /* already gone */ }
    },
    async saveConfig(cfg) {
      this.common.config = Object.assign({}, this.common.config, cfg);
      if (this.mode === 'folder') { await writeFile(this.libDir, 'ai-center.json', JSON.stringify(this.common.config, null, 2) + '\n'); this.scheduleBundle(); }
      else { this.overlay.config = this.common.config; this.saveOverlay(); }
      this.emit('change');
    },
    async writeAll() {
      for (const f of C.libraryToFiles(this.common)) await writeFile(this.libDir, f.path, f.content);
      if (this.rootDir !== this.libDir) for (const p of this.projects) for (const f of C.projectToFiles(p)) await writeFile(this.rootDir, `projects/${p.id}/${f.path}`, f.content);
    },
    scheduleBundle: null,
    async writeBundle() {
      if (this.mode !== 'folder' || !this.libDir) return;
      try { await writeFile(this.libDir, 'library.bundle.js', C.serializeBundle(this.common, this.projects)); this.bundleInfo = { generatedAt: new Date().toISOString() }; }
      catch (e) { console.warn('Could not write the bundle', e); }
    },
    async importFiles(files, opts) {
      opts = opts || {};
      this.assertWritable();
      const lib = C.libraryFromFiles(files);
      let n = 0;
      for (const it of lib.items) {
        const exists = this.get(it.type, it.id);
        if (exists && opts.skipExisting) continue;
        await this.save(it, null, { quiet: true }); n++;
      }
      this.emit('change');
      return n;
    },
    /** Writes arbitrary files (exports) into a chosen folder. */
    async writeFilesTo(dirHandle, files) {
      for (const f of files) await writeFile(dirHandle, f.path, f.data !== undefined ? f.data : f.content);
    },
    async saveRun(run, report) {
      await idb.putRun(run);
      if (this.mode === 'folder' && this.rootDir) {
        try {
          const base = (this.rootDir === this.libDir ? '_runs/' : 'runs/') + run.id;
          await writeFile(this.rootDir, base + '/run.json', JSON.stringify(run, null, 2));
          await writeFile(this.rootDir, base + '/REPORT.md', report);
          if (run.log && run.log.length) await writeFile(this.rootDir, base + '/activity.log', AIC.core.runLogText(run) + '\n');
          for (const f of AIC.core.runFiles(run)) await writeFile(this.rootDir, base + '/files/' + f.path, f.content);
          return base;
        } catch (e) { console.warn(e); }
      }
      return null;
    },
    toggleFav(it) {
      const k = keyOf(it);
      prefs.favorites = prefs.favorites.includes(k) ? prefs.favorites.filter((x) => x !== k) : [k, ...prefs.favorites];
      savePrefs(); this.emit('prefs');
    },
    isFav(it) { return prefs.favorites.includes(keyOf(it)); },
    touch(it) {
      const k = keyOf(it);
      prefs.recent = [{ k, at: Date.now() }, ...prefs.recent.filter((r) => r.k !== k)].slice(0, 12);
      savePrefs();
    },
    keyOf
  };
  store.scheduleBundle = AIC.debounce(() => store.writeBundle(), 500);

  const bundleProjects = () => ((window.AIC_BUNDLE || {}).projects || []).map((p) => C.projectFromFiles(p.id, p.files));
  /** Changes in projects/ through the local server, when no folder is connected. */
  async function askServer(api, data) {
    let r = null;
    if (/^http/.test(window.location.protocol)) r = await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
    const answer = r && String(r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
    if (!answer) throw new Error('There is nowhere to save it. Connect the AI Center folder (the one that contains library/) or open the app with ai-center.command.');
    if (!r.ok) throw new Error(answer.error || 'HTTP ' + r.status);
    return answer;
  }
  /** Copies a file or a whole folder as it is, including what the app does not read. */
  async function copyEntry(from, to, name) {
    let file = null; try { file = await from.getFileHandle(name); } catch (e) { /* a folder */ }
    if (file) {
      const w = await (await to.getFileHandle(name, { create: true })).createWritable();
      await w.write(new Uint8Array(await (await file.getFile()).arrayBuffer()));
      return w.close();
    }
    const a = await from.getDirectoryHandle(name); const b = await to.getDirectoryHandle(name, { create: true });
    for await (const [n] of a.entries()) await copyEntry(a, b, n);
  }
  function stripRuntime(it) { const o = JSON.parse(JSON.stringify(it)); delete o._path; return o; }
  async function hasAny(dir, names) {
    for (const n of names) {
      try { await dir.getFileHandle(n); return true; } catch (e) { /* */ }
      try { await dir.getDirectoryHandle(n); return true; } catch (e) { /* */ }
    }
    return false;
  }
  /** Reads the library. Every file inside a skill folder is kept (text or binary); elsewhere only text files. */
  async function readTree(dir, prefix) {
    const out = [];
    for await (const [name, h] of dir.entries()) {
      if (name === '.DS_Store' || name === '.git' || name === 'node_modules' || (!prefix && name === 'library.bundle.js')) continue;
      if (name.startsWith('.') && !/^skills\/[^/]+\//.test(prefix)) continue;
      const p = prefix + name;
      if (h.kind === 'directory') { out.push(...await readTree(h, p + '/')); continue; }
      const inSkill = /^skills\/[^/]+\/./.test(p) && !/^skills\/[^/]+\/SKILL\.md$/i.test(p);
      const f = await h.getFile();
      if (inSkill) {
        if (f.size > C.RESOURCE_MAX_BYTES) { console.warn('Skipped (too large):', p); continue; }
        out.push({ path: p, content: C.contentFromBytes(new Uint8Array(await f.arrayBuffer())) });
      } else if ((TEXT_EXT.test(name) || /SKILL\.md$/.test(name)) && f.size < 768 * 1024) out.push({ path: p, content: await f.text() });
    }
    return out;
  }
  async function removeFile(dir, path) {
    const parts = path.split('/').filter(Boolean);
    try {
      let d = dir;
      for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
      await d.removeEntry(parts[parts.length - 1]);
    } catch (e) { /* already gone */ }
  }
  async function writeFile(dir, path, data) {
    const parts = path.split('/').filter(Boolean);
    let d = dir;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
    const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
    const w = await fh.createWritable();
    await w.write(data && typeof data === 'object' && C.isBinary(data) ? C.contentToData(data) : data);
    await w.close();
  }

  AIC.store = store;
})();
