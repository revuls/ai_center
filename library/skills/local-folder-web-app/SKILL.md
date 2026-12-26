---
name: local-folder-web-app
description: Builds small single-page apps in plain HTML, CSS and vanilla JavaScript that open by double-clicking index.html, with no server, build step or dependencies, and that keep their data as JSON files in a "data" folder next to the app so a team can share it through OneDrive or SharePoint. Covers the folder layout, reading and writing with the File System Access API in Chrome and Edge, remembering the folder after the first pick, one-file-per-record storage, edit-conflict detection with field-level merge, and why FileReader alone cannot do this. Use it when asked for an offline or serverless internal tool, a portable HTML app, or an app whose data must live in shared JSON files. Not for apps with a backend, a database, user accounts, frameworks or build tools.
metadata:
  title: Local folder web apps
  icon: 🗂️
  tags: frontend, html, javascript, offline
  audience: dev
  targets: any
  status: draft
  version: "0.2.0"
  author: AI Center
  updated: 2026-12-26
---

# Local folder web apps

Build a small app that people open by double-clicking `index.html` in a shared OneDrive or SharePoint folder. The app keeps its data as JSON files in the `data` folder next to it.

## Key facts (correct the request when it assumes otherwise)

| Common assumption | Reality | What to do |
|---|---|---|
| "Use `FileReader` to save into `data/`" | `FileReader` only **reads** files the user picked. It cannot list a folder and **cannot write**. | Read and write with the **File System Access API**: `showDirectoryPicker()`, `FileSystemDirectoryHandle`, `createWritable()`. Say this to the user. |
| "Load `data/x.json` with `fetch`" | Under `file://`, `fetch` and XHR to local files are blocked. | Read only through the directory handle. Never `fetch('data/…')`. |
| "Use ES modules" | `<script type="module">` does not load from `file://`. | Classic `<script src>` tags in dependency order. |
| "Any browser" | Only **Chrome and Edge** (desktop) can choose and write a folder. Firefox and Safari cannot write; mobile is not supported. | Target Chrome/Edge. Elsewhere the app shows a clear message. Never claim saving works in Firefox or Safari. |
| "One `data.json` file for everything" | OneDrive has no locking: the last save wins and others' changes are lost or become conflict copies. | **One file per record**: `data/<collection>/<id>.json`. |
| "It should never ask for the folder" | A page cannot locate its own folder. | Ask **once**, save the handle in IndexedDB, and afterwards restore it. Later visits need at most one click, and none if the user chooses "Allow on every visit". |

## Procedure

1. **Confirm fit and inputs.** Check that the request has no backend, login, database or framework need; if it does, say this skill does not fit and stop. Collect:
   - the app's purpose and **name** (derive a short lowercase folder name and `APP_ID` from the request, e.g. `vacation-requests`);
   - collections and fields, with which are required;
   - how many people edit at the same time;
   - whether the data includes personal data (names of employees or customers, health, salaries). The folder has no access control, so keep only the fields that are needed and ask who may open the folder.
   If something essential is missing, ask; otherwise label it as an *Assumption*.
2. **Create the folder from the starter.** Copy [`assets/starter/`](assets/starter/) into `<app-name>/`:
   ```
   <app-name>/
   ├── index.html          # double-click entry point
   ├── css/app.css
   ├── js/storage.js       # the ONLY code that touches files
   ├── js/app.js           # UI; calls window.Store only
   ├── data/.gitkeep       # data/<collection>/<id>.json at runtime
   └── README.md           # for end users
   ```
   Nothing from a CDN, no npm, no build step: the app must work offline from a synced folder.
3. **Set the app identity** in `js/storage.js`: `APP_ID` (unique, letters, digits, `-`, `_`, ≤ 32 characters; all `file://` pages share one browser storage, so it must not collide with other apps), `SCHEMA_VERSION` and `upgrade()`.
4. **Keep the storage contract** (`window.Store`); change it only with a reason:

   | Function | Behaviour |
   |---|---|
   | `restoreFolder()` | On load, without prompts: `unsupported`, `none` (never chosen, or the saved folder is gone), `prompt` or `granted`. |
   | `connectFolder()` | From a click. With a saved folder it only calls `requestPermission()`; if access is denied or the folder is gone, it forgets the folder and throws code `pick-again` so the **next** click opens `showDirectoryPicker()`. Accepts the `data` folder or the app folder that contains it; never creates `data/` elsewhere. Saves the handle in IndexedDB. |
   | `list(collection)` | `{ records, skipped }`. Skips names that are not `<uuid>.json` (OneDrive conflict copies) and invalid JSON, and reports them. A missing collection is empty; a missing **data folder** throws code `folder-missing`, never "0 records". |
   | `get(collection, id)` | One record or `null`. |
   | `save(collection, record, user, { base, force })` | Creates (no `id`) or updates. An update **requires `base`**: the record exactly as it was loaded for editing; without it, it throws instead of writing blindly. Returns `status`: `saved`, `merged`, `conflict` (nothing written), `deleted` (someone removed the file; nothing written) or `overwritten` (with `force`). |
   | `remove(collection, id, { base, force })` | Requires `base` (the record as the user saw it). Returns `removed`, `deleted` (already gone) or `conflict` (changed since `base`; nothing deleted). |

   There is no hidden cache of "last read" versions: the UI owns the base of each edit, so reloading the list never moves it.

5. **Apply the data rules.**
   - Every record has `id` (`crypto.randomUUID()`), `schemaVersion`, `createdAt`, `updatedAt` (ISO 8601) and `updatedBy`.
   - Keep records flat; the merge works per top-level field.
   - Validate on load: file name equals `<id>.json`, JSON parses, required fields exist. Invalid files are skipped and listed, never fatal.
   - Write with `createWritable()` (temp file, replaced on `close()`); call `abort()` on error.
6. **Handle conflicts before every write.** Keep the record as it was when the user opened the edit (`editBase` in `app.js`) and pass it as `base`. `save()` re-reads the file; if it differs in any way from `base`:
   - fields changed by only one person → **merge automatically** and tell the user;
   - the same field changed by both → **write nothing**; show who changed what and let the user keep their version or load the other;
   - file deleted by someone else → ask before recreating it.
   Compare the whole record, not only `updatedAt` (two saves can share a timestamp), and never compare clocks to pick a winner.
7. **Build the UI in `app.js`.**
   - Render every data value with `textContent` / `createElement`; never `innerHTML` with data.
   - Show the folder state: "Choose data folder" the first time, "Open data folder" when permission must be confirmed, nothing when granted.
   - Store the user's display name in `localStorage` under an `APP_ID`-prefixed key and send it as `updatedBy`.
   - Reload the list on **Refresh** and when the tab becomes visible again (if no edit is open). Reloading never changes `editBase`; build the saved record as `editBase` + form fields, not from the reloaded list.
   - On error code `folder-missing` or `pick-again`, go back to the **Choose data folder** button and keep the unsaved form values.
   - Show `skipped` files as a warning.
8. **Change the schema safely.** Bump `SCHEMA_VERSION`, upgrade old records in memory in `upgrade()`, and rewrite a file only when someone saves it. A bulk rewrite of all files needs explicit confirmation, a backup and no other editors.
9. **Write the end-user `README.md`** from the starter: how to open, Chrome/Edge only, the one-time folder pick, the data model table with an example per collection (invented data), sharing rules (do not rename files in `data/`, wait for OneDrive "Up to date", conflict copies) and limits (no access control, no real-time updates).
10. **Verify before handing over** and report what you ran:
    - double-click `index.html` in Chrome or Edge: no console errors;
    - first pick of `data/`, then create, edit, delete; reopen the browser and confirm the data is still there and no picker appears (at most one click);
    - edit the same record in two windows: different fields merge, the same field reports a conflict;
    - lost-update check: open record A for editing in window 1; change A's title in window 2 and save; click **Refresh** (or delete another record) in window 1; save notes in window 1. Expected: merge with the new title kept, never a silent overwrite;
    - rename or move `data/` after the first pick: the app asks to choose the folder again instead of showing 0 records;
    - drop an invalid file (`x (1).json`) into the collection: it is listed as skipped;
    - open in Firefox or Safari: the "use Chrome or Edge" message appears.
    If you cannot open a browser, mark these checks NOT RUN; do not say the app works.

Read [references/browser-support.md](references/browser-support.md) when a user needs another browser or permissions behave unexpectedly. Read [references/shared-folder-pitfalls.md](references/shared-folder-pitfalls.md) when many people edit at once, conflict copies appear, or the schema changes.

## Out of scope

Servers, databases, logins or access control; frameworks, npm, bundlers, TypeScript; real-time collaboration; setting OneDrive or SharePoint permissions. A shared folder gives everyone with access full read and write rights; say so in the README and the answer.

## Output

1. The app folder, complete, in the layout of step 2.
2. The data model: collections, fields and one invented example record each (also in `README.md`).
3. The end-user `README.md`.
4. A handover note with: assumptions; corrections made to the request (e.g. FileReader cannot write); each check of step 10 marked as run or NOT RUN; limits (Chrome/Edge only, no access control, merge is per field, sync delay).

## Common mistakes

- Using `fetch('data/…')` or `type="module"`: both fail from a double-click.
- Using `FileReader` or a download link as the save mechanism in Chrome/Edge.
- One shared JSON file, or file names that are not the record id.
- Calling `requestPermission()` or `showDirectoryPicker()` on page load instead of in a click handler.
- Taking the merge base from the latest list read: a Refresh during an edit then hides other people's changes. Bind the base to the edit.
- Calling `save()` for an existing record without `base`, or `force: true` without asking the user.
- Asking for the folder on every visit instead of restoring the saved handle.
- Building rows with `innerHTML` from data.
- Claiming the app was tested when no browser was opened.
