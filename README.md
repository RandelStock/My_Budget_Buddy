# Budget Buddy

A private budget tracker that runs on your own computer. It is the full-stack version of the Google Apps Script app.

## You need
- [Node.js](https://nodejs.org) 22.18 or newer (the LTS version is fine)

## First time
```bash
npm install
```
Put your workbook (Google Sheets → File → Download → Microsoft Excel) in the `data` folder, then bring your records in:
```bash
npm run import
```
Start the app and open http://localhost:3000. Choose **Create account** once: your imported records will be there.
```bash
npm run dev
```

## Commands
| Command | What it does |
|---|---|
| `npm run dev` | Runs the app while you work on it |
| `npm run build`, then `npm start` | Runs the faster, finished version |
| `npm run import -- --check` | Compares the workbook without saving anything |
| `npm run import -- --replace` | Replaces the records with a newer workbook. The old ones are backed up first |
| `npm run reset-password` | Gives you a temporary password |
| `npm test` | Runs the server tests |

`--replace` also discards anything you added in this app after the last import.

## Folders
| Folder | What is inside |
|---|---|
| `public/app` | The Budget Buddy screens (`budget.js`, `settings-reports.js`, `styles.css`). `api.js` connects them to the server |
| `app` | Next.js: the `/api/<action>` route, and the home of new React pages |
| `server` | Business rules: `budget.ts` (records), `auth.ts` (login), `schema.ts` (database), `import-sheet.ts` (import), `buyers.ts` (buyer prices) |
| `data` | Your database, backups and workbook. Git ignores everything here |
| `docs` | What was moved, how, and what comes next |

## Your data
- Everything is in `data/budget.db`. The app copies it to `data/backups` on each day you save something, and keeps the newest 30.
- **To restore:** stop the app, delete `budget.db-wal` and `budget.db-shm` if they exist, then copy a backup over `data/budget.db`.
- Those backups are on the same disk, so also copy the `data` folder somewhere else now and then.
- The app answers only this computer. Other devices on your Wi-Fi can't open it.

## Buyer prices (Holdings)
Set `BUYER_SHEET_ID` in `.env.local` if that sheet is shared as "Anyone with the link". Otherwise download it as `data/buyers.xlsx`.
