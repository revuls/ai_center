# My app

<!-- Replace "My app", the purpose line and the data model below. Keep the other sections. -->

What it is for: TODO one sentence.

## Open it

1. Open the shared folder (synced from OneDrive or SharePoint) on your computer.
2. Double-click `index.html`. It opens in your browser; nothing is installed and no server is used.
3. Use **Microsoft Edge or Google Chrome**. Other browsers cannot save to the folder.
4. **First time only:** click **Choose data folder** and select the `data` folder next to `index.html`.
5. Later visits may ask you to click **Open data folder** and allow access. Choose **Allow on every visit** if the browser offers it, and it will stop asking.

Type your name at the top so others can see who changed each record.

## Where the data lives

```
data/
└── <collection>/
    └── <id>.json   ← one file per record
```

| Collection | Fields | Example |
|---|---|---|
| `items` | `title` (text, required), `notes` (text) | `{ "title": "Example", "notes": "" }` |

Every record also has `id`, `schemaVersion`, `createdAt`, `updatedAt` and `updatedBy`. Use made-up values only in examples.

## Sharing rules

- **Do not rename, move or edit files in `data/` by hand.** Files that are not named `<id>.json` are ignored.
- Wait until OneDrive shows the folder as up to date before you start working, and keep the app open only while you use it.
- If two people change the same record, the app merges changes to different fields. If you both changed the same field, it asks which version to keep.
- If the app says the data folder was moved or not found, wait for OneDrive to finish syncing, then click **Choose data folder** and select the `data` folder again.
- Files with names like `…-PCNAME.json` or `… (1).json` are OneDrive conflict copies. The app lists them as ignored; ask the owner of the folder to check them and delete them.

## Limits

- **No access control:** everyone who can open the shared folder can read and change all the data. Do not store passwords or sensitive personal data here.
- **Personal data (GDPR):** keep only the personal data the app really needs, agree with the folder owner who may open the folder, and delete records that are no longer needed.
- No real-time updates: click **Refresh**, or switch back to the tab, to see other people's changes.
- Firefox and Safari cannot open the data folder.
