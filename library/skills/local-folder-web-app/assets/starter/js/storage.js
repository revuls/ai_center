/*
 * storage.js: the only file that touches the data folder.
 *
 * Classic script (not an ES module): Chrome and Edge block module scripts
 * loaded from file://, and this app must open with a double-click.
 *
 * Layout on disk:  data/<collection>/<id>.json   (one record per file)
 * Public API:      window.Store (see the bottom of this file)
 *
 * Conflict rule: every update and delete must say which version the user
 * started from (options.base = the record exactly as it was loaded for
 * editing). The file is re-read before writing and compared, as a whole,
 * with that base (not only updatedAt: two saves can share a timestamp).
 * There is no hidden cache of "last read" versions, so refreshing the list
 * while a form is open can never hide another person's change.
 */
(function () {
  'use strict';

  // CHANGE PER APP ------------------------------------------------------
  // Unique id for this app. Every file:// page shares the same browser
  // storage, so two apps with the same id would share the saved folder.
  // Letters, digits, "-" and "_" only, at most 32 characters.
  var APP_ID = 'my-app';
  // Bump when the record shape changes, and handle the old shape in upgrade().
  var SCHEMA_VERSION = 1;
  function upgrade(record) {
    // Example for version 2: if (record.schemaVersion < 2) record.notes = record.notes || '';
    return record;
  }
  // ---------------------------------------------------------------------

  var DATA_FOLDER = 'data';
  var DB_NAME = 'local-folder-web-app';
  var DB_STORE = 'handles';
  var ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var COLLECTION_PATTERN = /^[a-z0-9][a-z0-9-]{0,40}$/;
  var META_FIELDS = ['id', 'schemaVersion', 'createdAt', 'updatedAt', 'updatedBy'];
  var FORBIDDEN_KEYS = ['__proto__', 'constructor', 'prototype'];

  var dataDir = null; // FileSystemDirectoryHandle of data/

  /** Error with a machine-readable code the UI can react to. */
  function storeError(code, message) {
    var error = new Error(message);
    error.code = code;
    return error;
  }

  // --- Saved folder handle (IndexedDB) ---------------------------------

  function idb(mode, action) {
    return new Promise(function (resolve, reject) {
      var open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = function () { open.result.createObjectStore(DB_STORE); };
      open.onerror = function () { reject(open.error); };
      open.onsuccess = function () {
        var db = open.result;
        var tx = db.transaction(DB_STORE, mode);
        var request = action(tx.objectStore(DB_STORE));
        tx.oncomplete = function () { db.close(); resolve(request ? request.result : undefined); };
        tx.onerror = function () { db.close(); reject(tx.error); };
      };
    });
  }

  async function forgetFolder() {
    dataDir = null;
    await idb('readwrite', function (store) { return store.delete(APP_ID); });
  }

  /** True if the saved data folder still exists where the handle points. */
  async function folderExists(handle) {
    try {
      // eslint-disable-next-line no-unused-vars
      for await (var ignored of handle.keys()) break;
      return true;
    } catch (error) {
      if (error.name === 'NotFoundError') return false;
      throw error;
    }
  }

  function isSupported() {
    return typeof window.showDirectoryPicker === 'function' && 'indexedDB' in window;
  }

  /**
   * Restores the folder chosen in an earlier session. Never shows a prompt.
   * Returns 'unsupported', 'none' (never chosen, or the saved folder was
   * moved, renamed or deleted), 'prompt' (needs one click) or 'granted'.
   */
  async function restoreFolder() {
    if (!isSupported()) return 'unsupported';
    var handle = await idb('readonly', function (store) { return store.get(APP_ID); });
    if (!handle) return 'none';
    var state = await handle.queryPermission({ mode: 'readwrite' });
    if (state !== 'granted') { dataDir = handle; return 'prompt'; }
    if (!(await folderExists(handle))) { await forgetFolder(); return 'none'; }
    dataDir = handle;
    return 'granted';
  }

  /**
   * Call from a click handler (browsers require a user gesture).
   * If a folder was saved, it only asks for permission. If permission is
   * denied or the folder is gone, it forgets the folder and throws code
   * 'pick-again': the next click opens the folder picker. (The picker is not
   * opened in the same click because the permission prompt may have used up
   * the click's user activation.)
   */
  async function connectFolder() {
    if (!isSupported()) throw storeError('unsupported', 'This browser cannot save to a folder. Open the app in Chrome or Edge.');
    if (dataDir) {
      var state = await dataDir.requestPermission({ mode: 'readwrite' });
      if (state === 'granted' && await folderExists(dataDir)) return dataDir.name;
      await forgetFolder();
      throw storeError('pick-again', 'Could not open the saved data folder. Click "Choose data folder" and select it again.');
    }
    var picked = await window.showDirectoryPicker({ id: APP_ID, mode: 'readwrite' });
    if (picked.name !== DATA_FOLDER) {
      try {
        picked = await picked.getDirectoryHandle(DATA_FOLDER); // never create it in a wrong folder
      } catch (error) {
        if (error.name === 'NotFoundError' || error.name === 'TypeMismatchError') {
          throw storeError('wrong-folder', 'Choose the "' + DATA_FOLDER + '" folder next to index.html.');
        }
        throw error;
      }
    }
    dataDir = picked;
    await idb('readwrite', function (store) { return store.put(dataDir, APP_ID); });
    return dataDir.name;
  }

  // --- Helpers ----------------------------------------------------------

  /** Fails with code 'folder-missing' instead of looking like an empty collection. */
  async function requireFolder() {
    if (!dataDir) throw storeError('folder-missing', 'No data folder connected.');
    if (!(await folderExists(dataDir))) {
      await forgetFolder();
      throw storeError('folder-missing', 'The data folder was moved, renamed or is not synced yet. Choose it again.');
    }
  }

  function checkCollection(collection) {
    if (!COLLECTION_PATTERN.test(collection)) throw new Error('Invalid collection name: ' + collection);
  }

  function checkId(id) {
    if (!ID_PATTERN.test(id)) throw new Error('Invalid record id: ' + id);
  }

  async function collectionDir(collection, create) {
    checkCollection(collection);
    return dataDir.getDirectoryHandle(collection, { create: create });
  }

  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function isValid(record, fileName) {
    return record !== null && typeof record === 'object' && !Array.isArray(record) &&
      typeof record.id === 'string' && record.id + '.json' === fileName &&
      typeof record.updatedAt === 'string' &&
      !Object.keys(record).some(function (k) { return FORBIDDEN_KEYS.indexOf(k) !== -1; });
  }

  async function readFile(fileHandle) {
    var file = await fileHandle.getFile();
    var record = JSON.parse(await file.text());
    if (!isValid(record, fileHandle.name)) throw new Error('Not a valid record: ' + fileHandle.name);
    return upgrade(record);
  }

  /** Reads one record. Returns null if it does not exist. */
  async function readRecord(collection, id) {
    checkId(id);
    try {
      var dir = await collectionDir(collection, false);
      return await readFile(await dir.getFileHandle(id + '.json'));
    } catch (error) {
      if (error.name === 'NotFoundError') return null;
      throw error;
    }
  }

  async function writeFile(dir, name, data) {
    var fileHandle = await dir.getFileHandle(name, { create: true });
    var writable = await fileHandle.createWritable(); // writes to a temp file, replaces on close
    try {
      await writable.write(JSON.stringify(data, null, 2) + '\n');
      await writable.close();
    } catch (error) {
      try { await writable.abort(); } catch (ignored) { /* already closed */ }
      throw error;
    }
  }

  /** The base must be the same record, as loaded from a file. */
  function checkBase(base, id) {
    if (!base || base.id !== id || typeof base.updatedAt !== 'string') {
      throw new Error('Updating or deleting a record needs options.base: the record exactly as it was loaded for editing.');
    }
  }

  /**
   * Field-level three-way merge. A field changed only on one side wins;
   * a field changed differently on both sides is a conflict (mine is kept
   * in the result, the caller decides whether to save it).
   */
  function merge(base, mine, theirs) {
    var result = copy(theirs);
    var conflicts = [];
    var fields = new Set(Object.keys(base).concat(Object.keys(mine), Object.keys(theirs)));
    fields.forEach(function (field) {
      if (META_FIELDS.indexOf(field) !== -1 || FORBIDDEN_KEYS.indexOf(field) !== -1) return;
      var b = base[field], m = mine[field], t = theirs[field];
      if (same(m, b)) return;                         // I did not change it: keep theirs
      if (!same(t, b) && !same(t, m)) conflicts.push(field);
      if (m === undefined) delete result[field]; else result[field] = copy(m);
    });
    return { record: result, conflicts: conflicts };
  }

  // --- Public operations ------------------------------------------------

  /**
   * Lists every record of a collection. Files that are not "<uuid>.json" or
   * do not parse (for example OneDrive conflict copies) are returned in
   * `skipped` so the UI can tell the user. A collection folder that does not
   * exist yet is empty; a missing data folder throws code 'folder-missing'.
   */
  async function list(collection) {
    await requireFolder();
    var records = [];
    var skipped = [];
    var dir;
    try {
      dir = await collectionDir(collection, false);
    } catch (error) {
      if (error.name === 'NotFoundError') return { records: records, skipped: skipped };
      throw error;
    }
    for await (var entry of dir.values()) {
      if (entry.kind !== 'file') continue;
      var id = entry.name.replace(/\.json$/i, '');
      if (!/\.json$/i.test(entry.name) || !ID_PATTERN.test(id)) { skipped.push(entry.name); continue; }
      try {
        records.push(await readFile(entry));
      } catch (error) {
        skipped.push(entry.name);
      }
    }
    return { records: records, skipped: skipped };
  }

  async function get(collection, id) {
    await requireFolder();
    return readRecord(collection, id);
  }

  /**
   * Saves a record. Without `id` it creates one. With `id`, options.base is
   * required (the record as loaded for editing) unless options.force is set.
   * Returns { status, record, conflicts, theirs }, where status is:
   *   'saved'       written
   *   'merged'      someone else changed other fields; both changes kept
   *   'conflict'    same field changed by both; nothing written
   *   'deleted'     someone else deleted the file; nothing written
   *   'overwritten' written with options.force; on conflicting fields mine won
   */
  async function save(collection, draft, user, options) {
    options = options || {};
    await requireFolder();
    var dir = await collectionDir(collection, true);
    var now = new Date().toISOString();
    var record = copy(draft);
    var status = 'saved';
    var conflicts = [];

    if (!record.id) {
      record.id = crypto.randomUUID();
      record.createdAt = now;
    } else {
      checkId(record.id);
      var base = options.base;
      if (!options.force) checkBase(base, record.id);
      var theirs = await readRecord(collection, record.id);
      if (!theirs && !options.force) {
        return { status: 'deleted', record: record, conflicts: [], theirs: null };
      }
      if (theirs && base && !same(theirs, base)) {
        var merged = merge(base, record, theirs);
        conflicts = merged.conflicts;
        if (conflicts.length && !options.force) {
          return { status: 'conflict', record: record, conflicts: conflicts, theirs: theirs };
        }
        record = merged.record;
        status = conflicts.length ? 'overwritten' : 'merged';
      } else if (theirs && !base) {
        status = 'overwritten'; // forced write with no base: explicit caller decision
      }
    }

    record.schemaVersion = SCHEMA_VERSION;
    record.updatedAt = now;
    record.updatedBy = user || 'unknown';
    await writeFile(dir, record.id + '.json', record);
    return { status: status, record: record, conflicts: conflicts, theirs: null };
  }

  /**
   * Deletes a record. options.base (the record as the user saw it) is
   * required unless options.force is set. Returns { status, theirs }:
   *   'removed'   file deleted
   *   'deleted'   someone else had already deleted it; nothing to do
   *   'conflict'  someone changed it since `base`; nothing deleted
   */
  async function remove(collection, id, options) {
    options = options || {};
    checkId(id);
    await requireFolder();
    if (!options.force) checkBase(options.base, id);
    var theirs = await readRecord(collection, id);
    if (!theirs) return { status: 'deleted', theirs: null };
    if (!options.force && !same(theirs, options.base)) {
      return { status: 'conflict', theirs: theirs };
    }
    var dir = await collectionDir(collection, false);
    await dir.removeEntry(id + '.json');
    return { status: 'removed', theirs: null };
  }

  window.Store = {
    APP_ID: APP_ID,
    isSupported: isSupported,
    restoreFolder: restoreFolder,
    connectFolder: connectFolder,
    folderName: function () { return dataDir ? dataDir.name : null; },
    list: list,
    get: get,
    save: save,
    remove: remove
  };
})();
