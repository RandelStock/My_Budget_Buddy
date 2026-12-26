# Moving from Google Apps Script

## What the old app was
- `Code.gs`: login, reading and saving a Google Sheet, photos, buyer prices.
- `Index.html`: all screens **and most business rules** (paydays, bill dates, plans, savings, reports), in about 500 functions.
- Wallet balances and debt payments were formulas inside the sheet.

## What happened to each part
| Before | Now |
|---|---|
| `Index.html` | `public/app`, split into files. Same screens and same calculations |
| `google.script.run` | `public/app/api.js` → `POST /api/<action>` |
| `Code.gs` | `server/*.ts` |
| Sheet tabs | SQLite tables in `server/schema.ts` |
| Formulas in Accounts F and Debts F | Views `account_balances` and `debt_payments` |
| Buyers sheet | Link or `data/buyers.xlsx`, read by `server/buyers.ts` |
| Admin menu | `npm run reset-password` |

## Database
| Table | Holds |
|---|---|
| `accounts`, `transactions`, `savings`, `debts`, `bills`, `budgets`, `holdings` | One row per record. `transactions.debt_id` points to `debts` |
| `holidays`, `value_snapshots` | No-pay days, and daily holding values |
| `settings` | Pay setup, plans, goals, categories and screen preferences, as JSON |
| `owner`, `sessions`, `photos`, `meta` | Login, photos, and the data version that stops an old tab overwriting newer data |

Money is stored in centavos. Dates are `YYYY-MM-DD`.

## API
All calls are `POST /api/<action>` with `{"args": [...]}`. They answer `{"result": ...}` or `{"error": "..."}`.

| Action | Arguments |
|---|---|
| `signUp`, `logIn`, `resetWithCode` | username, password, name / username, password / username, code, new password |
| `logOut`, `getData`, `getVer`, `getPhotos` | token |
| `saveAll` | token, changed sections, version (or null to force) |
| `changePassword`, `newRecoveryCode`, `setDisplayName` | token, current, new / token, password / token, name |
| `savePhoto` | token, `p` or `c`, JPEG data URL (empty removes it) |
| `getBuyerPrices` | token, refresh? |

## Things found on the way
- **Dates looked one day early in the exported file.** The sheet used US Pacific time and the script Philippine time. The importer converts them and stops if any date doesn't fit.
- **Column titles in Transactions are shifted.** J is titled "Note" but holds Unplanned, and L holds the note. The importer follows the app, not the titles.
- A debt payment with no debt ID still lowers the wallet balance but counts toward no debt, as before.

## What changed on purpose
- One owner instead of many users. Other people's tabs are never imported.
- Old passwords can't be moved because their secret key stays in Google. You create a new login once.
- SQLite instead of PostgreSQL, and no separate Python or NestJS service, because this runs on one computer for one person. The SQL is kept in `server/`, so moving to PostgreSQL later touches only that folder.

## Next: BeforeYouDo
1. Calculation engine in `server/`, with tests (cash flow, savings, installments, interest).
2. Its own tables for decisions, scenarios and branches. It reads the budget and never changes it.
3. React pages in `app/`: decision steps, what-if sliders, branches, timeline, comparison, PDF.
4. AI later, if wanted.
