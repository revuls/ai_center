# Shared folder pitfalls (OneDrive / SharePoint)

Read this when more than one person edits the data, when files appear or disappear unexpectedly, or when the record shape changes.

> Status: based on documented OneDrive sync behaviour and the design of `storage.js`; **not yet verified in this library**. Test each scenario with two accounts before the skill leaves `draft`.

## Why one file per record

OneDrive syncs whole files and has no locking. If everyone writes one big `data.json`, the last save wins and every other change since the last sync is lost. With `data/<collection>/<id>.json`, two people only collide when they edit the **same record**, and the app can detect it.

## What can go wrong

| Situation | What happens | How the starter handles it |
|---|---|---|
| Two people edit **different fields** of the same record | Second save finds a file that differs from the version it started editing (`base`) | Field-level three-way merge; both changes are kept (`status: 'merged'`). |
| Two people edit the **same field** | Real conflict | Nothing is written; the user chooses to keep their version or load the other one (`status: 'conflict'`). |
| Both save while one of them is **offline** or before sync finishes | OneDrive keeps both files and renames one (`<id>-PCNAME.json` or `<id> (1).json`) | Names that are not `<uuid>.json` are ignored and listed as warnings. A person must compare and delete the copy. |
| Someone deletes a record another person is editing | Save finds no file | `status: 'deleted'`; the user decides whether to recreate it. |
| Delete of a record changed by someone else | Possible loss of their change | `remove()` refuses unless the user confirms (`status: 'conflict'`). |
| Files On-Demand (cloud-only placeholders) | First read downloads the file; slower on a big folder | Acceptable up to a few thousand records. Suggest "Always keep on this device" for the app folder. |
| Someone edits or renames a JSON file by hand | Invalid JSON or wrong name | The file is skipped and listed; it never crashes the app. |
| A user clicks **Refresh** while an edit form is open | The list now shows the other person's newer version | The edit keeps its own `base` (`editBase`), so the save still merges or reports a conflict. Never take the base from the latest list read. |
| The `data` folder is renamed, moved or not synced yet | The saved handle points nowhere | `folder-missing`: the app forgets the handle and asks to choose the folder again, instead of showing 0 records. |
| A file contains keys such as `__proto__` | Could change object prototypes during merge | `isValid()` rejects the file; it is listed as skipped. |
| Two people **create** records at the same time | No collision | IDs come from `crypto.randomUUID()`. |

The merge compares top-level fields with `JSON.stringify`. Keep records flat; a nested object is merged as one value.

## Timing limits

- Conflict detection only sees what has already synced. If OneDrive has not downloaded the other person's change yet, the save succeeds locally and OneDrive creates a conflict copy later. Tell users to wait for "Up to date" before editing.
- `updatedAt` comes from each user's clock and two saves can share a timestamp. Conflict detection compares the whole re-read record with `base`; `updatedAt` is never used to decide which change is newer.

## Changing the record shape (migrations)

1. Bump `SCHEMA_VERSION` in `storage.js`.
2. Handle the old shape in `upgrade(record)` when reading: add defaults, rename fields in memory.
3. Do **not** rewrite every file at once: a bulk rewrite touches every record and causes sync conflicts for everyone. Records are rewritten in the new shape when someone saves them.
4. Never remove a field that older copies of the app still need while some users may run an old copy. All users open the same `index.html`, so this is rare, but a cached tab can be old: ask users to reload after an update.
5. A bulk migration needs explicit confirmation from the folder owner, a backup copy of `data/`, and a time when nobody else is editing.

## Security reminders

- A shared folder has no per-record permissions: everyone with access can read and change everything.
- Render data with `textContent` or `createElement`; never build HTML from data with `innerHTML`.
- Do not put secrets or sensitive personal data in the folder, and use invented data in examples.
- Personal data (GDPR): keep only the fields that are needed and agree with the folder owner who may open the folder.
