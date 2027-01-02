/* AI Center · views-projects.js — create and edit a project (squad) from the common library and share its items */
(function () {
  'use strict';
  const AIC = window.AIC;
  const { h, btn, modal } = AIC;
  const C = AIC.core;
  const S = AIC.store;
  const V = (AIC.views = AIC.views || {});
  const isGenerator = (i) => i.type === 'prompt' && i.tags.includes('ai-center-generator');

  /** Creates a project or, when given one, edits it. Resolves with the created project (true when edited), or null when cancelled. */
  V.projectDialog = function (project) {
    return new Promise((resolve) => {
      const base = project ? project.manifest : null;
      const data = project ? { name: project.name, description: project.description, area: project.area, owners: project.owners.slice(), uses: project.uses.slice(), targets: project.targets.slice() }
        : { name: '', description: '', area: S.prefs.area || '', owners: S.prefs.author ? [S.prefs.author] : [], uses: [], targets: ['copilot'] };
      const mandatory = new Set(C.mandatoryItems(S.common).map(S.keyOf));
      const items = S.common.items.filter((i) => data.uses.includes(S.keyOf(i)) || (i.status !== 'deprecated' && !isGenerator(i)));
      const missing = data.uses.filter((k) => !items.some((i) => S.keyOf(i) === k)); // in «uses» but not in the library
      const fld = (label, el, help, required) => h('div', { class: 'field' }, h('div', { class: 'lbl' }, label, required ? h('span', { class: 'req' }, '*') : null), el, help ? h('div', { class: 'help' }, help) : null);

      const folder = h('div', { class: 'help mono' });
      const error = h('div');
      const fail = (msg) => { error.innerHTML = ''; if (msg) { error.append(h('div', { class: 'callout err small', role: 'alert', style: { marginBottom: '12px' } }, '⛔', h('div', null, msg))); error.scrollIntoView({ block: 'nearest' }); } };
      const showFolder = () => { let id = project ? project.id : '…'; if (!project) try { id = C.newProject(data).id; } catch (e) { /* no name yet */ } folder.textContent = `projects/${id}/`; };
      const name = h('input', { type: 'text', value: data.name, autofocus: true, placeholder: 'e.g. Payments', oninput: (e) => { data.name = e.target.value; showFolder(); fail(''); } });

      /* ---------- pieces ---------- */
      const list = h('div', { class: 'uses-list' });
      const total = h('div', { class: 'help', 'aria-live': 'polite' });
      const search = h('input', { type: 'search', placeholder: 'Search the common library…', 'aria-label': 'Search the common library', oninput: () => draw() });
      const draw = () => {
        const q = C.norm(search.value);
        // What the project would get with this selection
        const view = new Set(C.projectLib(S.common, Object.assign({}, project || C.newProject({ name: 'x' }), { uses: data.uses })).items.map(S.keyOf));
        const at = list.scrollTop;
        list.innerHTML = '';
        const toggle = (k, on) => {
          data.uses = on ? [...data.uses, k] : data.uses.filter((x) => x !== k);
          draw();
          const again = list.querySelector(`[data-k="${CSS.escape(k)}"]`); if (again) again.focus();
        };
        const lost = missing.filter((k) => !q || C.norm(k).includes(q));
        if (lost.length) list.append(h('div', { class: 'group' }, '⚠ Not in the common library'), ...lost.map((k) => h('label', null,
          h('input', { type: 'checkbox', 'data-k': k, checked: data.uses.includes(k), onchange: (e) => toggle(k, e.target.checked) }), h('span', { class: 'mono' }, k))));
        C.TYPE_ORDER.forEach((t) => {
          const rows = items.filter((i) => i.type === t && (!q || C.norm([i.name, i.id, i.description, i.tags.join(' ')].join(' ')).includes(q)));
          if (!rows.length) return;
          list.append(h('div', { class: 'group' }, C.TYPES[t].icon + ' ' + C.TYPES[t].label), ...rows.map((i) => {
            const k = S.keyOf(i);
            const picked = data.uses.includes(k);
            const auto = !picked && view.has(k);
            return h('label', { class: auto ? 'auto' : '', title: i.description },
              h('input', { type: 'checkbox', 'data-k': k, checked: picked || auto, disabled: auto, onchange: (e) => toggle(k, e.target.checked) }),
              h('span', null, (i.icon || C.TYPES[t].icon) + ' ' + i.name),
              auto ? h('span', { class: 'chip' }, mandatory.has(k) ? 'always included' : 'comes along') : null,
              i.status === 'deprecated' ? h('span', { class: 'chip' }, 'deprecated') : null,
              h('span', { class: 'desc' }, i.description));
          }));
        });
        if (!list.children.length) list.append(h('div', { class: 'muted small', style: { padding: '10px 0' } }, 'No results'));
        list.scrollTop = at;
        total.textContent = `${data.uses.length} chosen · ${view.size} of ${S.common.items.length} items in total, with what they need${project && project.items.length ? ' and its own' : ''}`;
      };

      const area = V.fieldWidget({ key: 'area', kind: 'combo' }, data, () => {});
      const targets = V.fieldWidget({ key: 'targets', kind: 'multi', options: Object.keys(C.EXPORTERS).map((k) => ({ value: k, label: C.EXPORTERS[k].label })) }, data, () => {});
      showFolder(); draw();

      let result = null;
      const save = btn(project ? 'Save changes' : 'Create project', async () => {
        fail('');
        if (!data.name.trim()) { fail('Give the project a name'); name.focus(); return; }
        save.disabled = true;
        try { if (project) { await S.editProject(data, base); result = true; } else result = await S.createProject(data); m.close(); }
        catch (e) { fail(e.message); }
        finally { save.disabled = false; }
      }, { cls: 'primary', icon: 'check' });
      const m = modal({
        title: project ? `Edit «${project.name}»` : 'New project', titleIcon: '👥', size: 'wide', sticky: true,
        body: [error,
          fld('Name', h('div', null, name, folder), 'The squad or area that shares these pieces.', true),
          fld('Description', V.fieldWidget({ key: 'description', kind: 'textarea' }, data, () => {})),
          h('div', { class: 'grid cols-2' }, fld('Owners', V.tagInput(data.owners, (v) => { data.owners = v; }), 'Who maintains it.'), fld('Tribe / Area', area)),
          fld('Common pieces it uses', h('div', null, search, list, total), 'Start with the workflows: their agents, skills, knowledge and hooks come along.'),
          fld('Export to', targets)],
        foot: (close) => [btn('Cancel', () => close(), { cls: 'ghost' }), save],
        onClose: () => resolve(result)
      });
    });
  };

  /** Button to move an own item of the selected project to the common library; null for the common ones. */
  V.shareButton = (it, cls) => (it._project && !it._replaces
    ? btn('Share', () => V.shareDialog(it), { cls: cls || '', icon: 'upload', title: 'Move it to the common library so that other projects can use it' }) : null);

  V.shareDialog = function (it) {
    // A run keeps using the pieces it started with
    if (V.runningCount()) { AIC.toast('A workflow is running. Wait for it or stop it before sharing.', 'err', 5000); return; }
    const key = S.keyOf(it);
    const project = S.project;
    let plan; try { plan = S.planShare(key); } catch (e) { AIC.toast(e.message, 'err', 6000); return; }
    const blocked = plan.blockers.length > 0;
    const callout = (cls, ico, list) => h('div', { class: 'callout small ' + cls, style: { marginTop: '10px' } }, ico, h('div', null, ...list.map((t) => h('div', null, t))));
    const error = h('div', { role: 'alert' });
    const share = btn('Move to the common library', async () => {
      error.innerHTML = ''; share.disabled = true;
      try { await S.shareItem(key, plan.notes); m.close(); AIC.toast(`«${it.name}» is now in the common library`, 'ok', 5000); }
      catch (e) { error.append(callout('err', '⛔', [e.message])); share.disabled = false; }
    }, { cls: 'primary', icon: 'check' });
    const m = modal({
      title: `Share «${it.name}»`, titleIcon: '👥',
      body: blocked ? [h('p', { style: { margin: 0 } }, 'It cannot be shared yet:'), callout('err', '⛔', plan.blockers)] : [
        h('p', { style: { margin: 0 } }, 'It moves from ', h('code', null, S.fileOf(it)), ' to ', h('code', null, 'library/' + C.pathFor(it)), `. ${project.name} keeps using it, now as a common item.`),
        h('p', null, 'Everybody will see it in the whole library. Each project that wants it chooses it in «Edit project».'),
        plan.notes.length ? callout('warn', '⚠', plan.notes) : null,
        callout('', '💡', [`Check first that it says nothing that is only true or only meant for ${project.name}.`]), error],
      foot: (close) => (blocked ? [btn('Close', () => close(), { cls: 'primary' })] : [btn('Cancel', () => close(), { cls: 'ghost' }), share])
    });
  };
})();
