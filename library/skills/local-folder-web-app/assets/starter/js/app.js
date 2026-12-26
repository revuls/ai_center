/*
 * app.js: the user interface. It never touches files directly; it only
 * calls window.Store (js/storage.js). Replace the "items" example with the
 * app's real collections and fields.
 */
(function () {
  'use strict';

  var COLLECTION = 'items'; // CHANGE: one folder per collection under data/
  var NAME_KEY = Store.APP_ID + ':userName';

  var el = {
    status: document.getElementById('status'),
    connect: document.getElementById('connect'),
    refresh: document.getElementById('refresh'),
    user: document.getElementById('user-name'),
    form: document.getElementById('item-form'),
    id: document.getElementById('item-id'),
    title: document.getElementById('item-title'),
    notes: document.getElementById('item-notes'),
    cancel: document.getElementById('cancel-edit'),
    list: document.getElementById('item-list'),
    warnings: document.getElementById('warnings')
  };

  var records = [];
  // The record exactly as it was when the user clicked Edit. It is the merge
  // base for Save: refreshing the list while editing must not change it.
  var editBase = null;

  function setStatus(text) { el.status.textContent = text; }

  function setReady(ready) {
    el.form.hidden = !ready;
    el.refresh.hidden = !ready;
    el.connect.hidden = ready;
  }

  function userName() { return el.user.value.trim() || 'unknown'; }

  function clearForm() {
    el.form.reset();
    el.id.value = '';
    editBase = null;
  }

  function fillForm(record) {
    editBase = structuredClone(record);
    el.id.value = record.id;
    el.title.value = record.title || '';
    el.notes.value = record.notes || '';
    el.title.focus();
  }

  // Always render with textContent: data comes from a shared folder.
  function render() {
    el.list.replaceChildren();
    records
      .slice()
      .sort(function (a, b) { return String(a.title || '').localeCompare(String(b.title || '')); })
      .forEach(function (record) {
        var li = document.createElement('li');
        var title = document.createElement('strong');
        title.textContent = record.title || '(untitled)';
        var meta = document.createElement('small');
        meta.textContent = 'Updated ' + new Date(record.updatedAt).toLocaleString() + ' by ' + (record.updatedBy || 'unknown');
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Edit';
        edit.addEventListener('click', function () { fillForm(record); });
        var del = document.createElement('button');
        del.type = 'button';
        del.textContent = 'Delete';
        del.addEventListener('click', function () { removeRecord(record); });
        li.append(title, meta, edit, del);
        el.list.append(li);
      });
  }

  function showSkipped(skipped) {
    el.warnings.textContent = skipped.length
      ? 'Ignored files in data/' + COLLECTION + ' (possible sync conflict copies): ' + skipped.join(', ')
      : '';
  }

  // The data folder was moved, renamed, not synced yet or access was denied.
  function handleStoreError(error, prefix) {
    if (error.code === 'folder-missing' || error.code === 'pick-again') {
      setReady(false);
      el.connect.textContent = 'Choose data folder';
      setStatus(error.message);
      return;
    }
    setStatus((prefix || '') + error.message);
  }

  async function load() {
    var result = await Store.list(COLLECTION);
    records = result.records;
    showSkipped(result.skipped);
    render();
    setStatus('Data folder connected · ' + records.length + ' record(s)');
  }

  async function connect() {
    try {
      await Store.connectFolder();
      setReady(true);
      await load();
    } catch (error) {
      if (error.name === 'AbortError') return; // the user closed the picker
      handleStoreError(error);
    }
  }

  async function saveRecord(event) {
    event.preventDefault();
    var draft = { title: el.title.value.trim(), notes: el.notes.value };
    if (!draft.title) { setStatus('Title is required.'); return; }
    // Mine = the version I started editing + my form changes (never the
    // latest list entry, which may already contain someone else's change).
    var base = editBase;
    if (base) draft = Object.assign({}, base, draft);
    try {
      var result = await Store.save(COLLECTION, draft, userName(), { base: base });
      if (result.status === 'conflict') {
        var keepMine = window.confirm(
          (result.theirs.updatedBy || 'Someone') + ' also changed: ' + result.conflicts.join(', ') +
          '.\n\nOK = save your version of those fields.\nCancel = discard your edits and load theirs.');
        if (!keepMine) { await load(); fillForm(result.theirs); return; }
        result = await Store.save(COLLECTION, draft, userName(), { base: base, force: true });
      } else if (result.status === 'deleted') {
        if (!window.confirm('Someone deleted this record. Save it again?')) { clearForm(); await load(); return; }
        result = await Store.save(COLLECTION, draft, userName(), { base: base, force: true });
      }
      clearForm();
      await load();
      if (result.status === 'merged') setStatus('Saved and merged with changes made by someone else.');
    } catch (error) {
      handleStoreError(error, 'Could not save: ');
    }
  }

  async function removeRecord(record) {
    if (!window.confirm('Delete "' + (record.title || '(untitled)') + '"?')) return;
    try {
      // Base = the version shown in the list when the user clicked Delete.
      var result = await Store.remove(COLLECTION, record.id, { base: record });
      if (result.status === 'conflict') {
        if (!window.confirm((result.theirs.updatedBy || 'Someone') + ' changed this record after you loaded it. Delete anyway?')) {
          await load();
          return;
        }
        await Store.remove(COLLECTION, record.id, { force: true });
      }
      if (el.id.value === record.id) clearForm();
      await load();
    } catch (error) {
      handleStoreError(error, 'Could not delete: ');
    }
  }

  async function start() {
    el.user.value = localStorage.getItem(NAME_KEY) || '';
    el.user.addEventListener('change', function () { localStorage.setItem(NAME_KEY, el.user.value.trim()); });
    el.connect.addEventListener('click', connect);
    // Safe while a form is open: the edit keeps its own base (editBase).
    el.refresh.addEventListener('click', function () { load().catch(handleStoreError); });
    el.form.addEventListener('submit', saveRecord);
    el.cancel.addEventListener('click', clearForm);
    // Pick up other people's changes when the user comes back to the tab.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !el.form.hidden && !el.id.value) {
        load().catch(handleStoreError);
      }
    });

    setReady(false);
    var state = await Store.restoreFolder();
    if (state === 'unsupported') {
      el.connect.hidden = true;
      setStatus('This browser cannot open the data folder. Open index.html in Chrome or Edge.');
    } else if (state === 'granted') {
      setReady(true);
      await load();
    } else if (state === 'prompt') {
      el.connect.textContent = 'Open data folder';
      setStatus('Click "Open data folder" and allow access (choose "Allow on every visit" if offered).');
    } else {
      el.connect.textContent = 'Choose data folder';
      setStatus('First time: choose the "data" folder next to index.html.');
    }
  }

  start().catch(handleStoreError);
})();
