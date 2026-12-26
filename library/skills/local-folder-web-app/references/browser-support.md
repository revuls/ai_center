# Browser support and file:// rules

Read this when a user's browser is not Chrome or Edge, when the app does not load from a double-click, or when folder permissions behave unexpectedly.

> Status: written from documented API behaviour; **not yet verified in this library**. Re-check each row in the target browser versions before the skill leaves `draft`. Sources: [MDN File System API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API), [MDN showDirectoryPicker](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker), [Chrome: persistent permissions](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api).

## What works where

| Capability | Chrome / Edge (desktop) | Firefox | Safari |
|---|---|---|---|
| `showDirectoryPicker()` (choose a folder) | ✅ | ❌ | ❌ |
| Write files (`createWritable()`) on a chosen folder | ✅ | ❌ | ❌ |
| Store the folder handle in IndexedDB | ✅ | — | — |
| "Allow on every visit" (persistent permission) | ✅ Chrome 122+ and recent Edge | — | — |
| `<input type="file" webkitdirectory>` (read only, one-off) | ✅ | ✅ | ✅ |
| Mobile browsers | ❌ not supported for this pattern | ❌ | ❌ |

This skill targets **Chrome and Edge only**. Do not promise saving in other browsers.

## Rules under `file://`

| Rule | Consequence for the app |
|---|---|
| `fetch('data/x.json')` and `XMLHttpRequest` to local files are blocked | Never read data with `fetch`. Read it through the directory handle. |
| `<script type="module">` from `file://` is blocked (origin `null`) | Use classic `<script src>` tags in dependency order, or put everything in one file. |
| `file://` pages share one storage origin in Chromium | `localStorage` and IndexedDB keys must include an app id (`APP_ID` in `storage.js`). |
| The page cannot know its own folder | The user must choose the `data` folder once; the handle is then saved. |
| CDN scripts need the network and add a supply-chain risk | Ship every file inside the app folder. |

## Permission flow (Chrome / Edge)

1. **First visit:** `restoreFolder()` returns `none`; the user clicks **Choose data folder** and picks `data`. The handle is saved in IndexedDB under `APP_ID`.
2. **Later visits:** `queryPermission()` returns `granted` (persistent permission was given) or `prompt`.
3. On `prompt`, show one button. `requestPermission()` must run inside the click handler; calling it on load throws or is ignored.
4. If the user chose **Allow on every visit**, later visits open directly. *Assumption to verify:* that this option is offered for `file://` pages, as it is for https sites.
5. If permission is denied or the handle is stale (folder moved or renamed), forget the saved handle and show **Choose data folder**: the **next** click opens the picker. Do not open the picker in the same click after a permission prompt; it may have used up the click's user activation (*Assumption to verify* in Chrome and Edge).

## If someone must use another browser

Options, in order of preference:

1. Ask them to use Edge or Chrome (normally available on managed Windows and Mac).
2. Read-only view: `<input type="file" webkitdirectory>` loads the `data` folder for viewing; saving is not possible.
3. If editing from other browsers is a hard requirement, this skill is the wrong architecture: propose a small server or a SharePoint list instead.
