// Database changes, oldest first. Never edit one that has been released: add a new entry at the end.
// Money is stored in centavos (whole numbers), so amounts never pick up rounding errors. Dates are 'YYYY-MM-DD'.
export const migrations: string[] = [
`
CREATE TABLE owner (
  id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL, name TEXT NOT NULL,
  password TEXT NOT NULL, recovery TEXT, must_change INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_login TEXT
) STRICT;
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL) STRICT;
CREATE TABLE photos (kind TEXT PRIMARY KEY CHECK (kind IN ('p','c')), data TEXT NOT NULL) STRICT;
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;

CREATE TABLE accounts (
  id INTEGER PRIMARY KEY, position INTEGER NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL,
  opening INTEGER NOT NULL DEFAULT 0, number TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE TABLE debts (
  id INTEGER PRIMARY KEY, position INTEGER NOT NULL, lender TEXT NOT NULL, amount INTEGER NOT NULL, borrowed_on TEXT NOT NULL, due_on TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY, position INTEGER NOT NULL, date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Income','Expense','Transfer','DebtPay','DebtIn')),
  category TEXT NOT NULL DEFAULT '', account TEXT NOT NULL DEFAULT '', to_account TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL, fee INTEGER NOT NULL DEFAULT 0, liters REAL NOT NULL DEFAULT 0, unplanned INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '', debt_id INTEGER REFERENCES debts(id) ON DELETE SET NULL
) STRICT;
CREATE INDEX tx_date ON transactions(date);
CREATE INDEX tx_account ON transactions(account);
CREATE INDEX tx_debt ON transactions(debt_id);
CREATE TABLE savings (
  id INTEGER PRIMARY KEY, position INTEGER NOT NULL, date TEXT NOT NULL, amount INTEGER NOT NULL, goal TEXT NOT NULL DEFAULT '', account TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX sav_account ON savings(account);
CREATE TABLE bills (
  id INTEGER PRIMARY KEY, position INTEGER NOT NULL, name TEXT NOT NULL, amount INTEGER NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'Monthly', due_on TEXT NOT NULL DEFAULT '', paid_on TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE TABLE budgets (category TEXT PRIMARY KEY, position INTEGER NOT NULL, monthly_limit INTEGER NOT NULL) STRICT;
CREATE TABLE holdings (
  id INTEGER PRIMARY KEY, position INTEGER NOT NULL, name TEXT NOT NULL, source TEXT NOT NULL DEFAULT '', estimate INTEGER NOT NULL DEFAULT 0,
  sold INTEGER NOT NULL DEFAULT 0, added_on TEXT NOT NULL, sold_for INTEGER NOT NULL DEFAULT 0, sold_on TEXT NOT NULL DEFAULT '',
  quantity REAL NOT NULL DEFAULT 1, elvebred REAL NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE holidays (date TEXT PRIMARY KEY, note TEXT NOT NULL DEFAULT '') STRICT;
CREATE TABLE value_snapshots (date TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT;
-- Pay setup, plans, goals, categories and screen preferences, one JSON value per key
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;

-- The same formulas your Google Sheet used in Accounts!F and Debts!F
CREATE VIEW account_balances AS SELECT a.id, a.opening
  + COALESCE((SELECT SUM(CASE WHEN t.type IN ('Income','DebtIn') THEN t.amount WHEN t.type = 'Transfer' THEN -t.amount - t.fee ELSE -t.amount END) FROM transactions t WHERE t.account = a.name COLLATE NOCASE), 0)
  + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'Transfer' AND t.to_account = a.name COLLATE NOCASE), 0)
  - COALESCE((SELECT SUM(s.amount) FROM savings s WHERE s.account = a.name COLLATE NOCASE), 0) AS balance FROM accounts a;
CREATE VIEW debt_payments AS SELECT d.id, COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'DebtPay' AND t.debt_id = d.id), 0) AS paid FROM debts d;
`,
`
-- BeforeYouDo. Hypothetical only: nothing here is counted in wallets, reports or budgets.
CREATE TABLE decisions (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, priority TEXT NOT NULL, timeline INTEGER,
  source TEXT NOT NULL CHECK (source IN ('budget','custom')),
  base TEXT NOT NULL,            -- JSON: the numbers used, kept as they were on that day
  guesses TEXT NOT NULL,         -- JSON: which of them are guesses
  insights TEXT NOT NULL,        -- JSON: the analysis shown for these results
  chosen TEXT, applied TEXT,     -- scenario you decided on, and what was added to the real budget
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX decisions_updated ON decisions(updated_at);
CREATE TABLE scenarios (
  decision_id TEXT NOT NULL REFERENCES decisions(id) ON DELETE CASCADE, id TEXT NOT NULL, parent_id TEXT, position INTEGER NOT NULL,
  title TEXT NOT NULL, note TEXT NOT NULL, made TEXT NOT NULL CHECK (made IN ('auto','me')),
  vars TEXT NOT NULL,            -- JSON: only what differs from the parent
  guesses TEXT NOT NULL,
  result TEXT NOT NULL,          -- JSON: calculated by shared/engine.ts when saved
  updated_at TEXT NOT NULL,
  PRIMARY KEY (decision_id, id),
  FOREIGN KEY (decision_id, parent_id) REFERENCES scenarios(decision_id, id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
) STRICT;
`,
];
