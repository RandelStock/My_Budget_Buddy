import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { closeDb } from '../server/db.ts';

export function freshDb() { closeDb(); process.env.BUDGET_DB = join(mkdtempSync(join(tmpdir(), 'bb-test-')), 'budget.db'); }

type Cell = string | number | null;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Builds a small .xlsx file in memory
export function workbook(tabs: Record<string, Cell[][]>) {
  const names = Object.keys(tabs), files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(`<workbook><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="r${i}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<Relationships>${names.map((_, i) => `<Relationship Id="r${i}" Target="worksheets/s${i}.xml"/>`).join('')}</Relationships>`),
  };
  names.forEach((n, i) => { files[`xl/worksheets/s${i}.xml`] = strToU8(`<worksheet><sheetData>${tabs[n].map((r, y) => `<row r="${y + 1}">${r.map((v, x) => v === null ? '' : typeof v === 'number' ? `<c r="${String.fromCharCode(65 + x)}${y + 1}"><v>${v}</v></c>` : `<c r="${String.fromCharCode(65 + x)}${y + 1}" t="str"><v>${esc(v)}</v></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`); });
  return zipSync(files);
}
export const serial = (iso: string) => Date.parse(iso + 'Z') / 864e5 + 25569;

// Made-up records. The sheet shows US Pacific time, so 2 Nov in Manila appears as 1 Nov 08:00.
export const sample = (over: Record<string, Cell[][]> = {}) => workbook({
  Accounts: [['ID'], ['A001', 'Cash', 'Cash', 'Cash', 100.1, 1329.85, '']],
  Transactions: [['ID'], ['T001', serial('2026-11-01T08:00:00'), 'Income', 'Job', 'Cash', null, 1500.25, null, null, 'No', null, 'Pay & bonus'], ['T002', serial('2026-10-24T09:00:00'), 'Expense', 'Food', 'Cash', null, 220.4, null, null, 'No'], ['T003', serial('2026-11-04T08:00:00'), 'DebtPay', 'Debt', 'Cash', null, 50.1, null, null, 'No', null, null, 'D001']],
  Savings: [['ID']], Debts: [['ID'], ['D001', serial('2026-11-01T21:30:00'), 'Tita', null, 500, 50.1, 449.9]],
  Bills: [['ID'], ['B001', 'Rent', null, 900, 'Monthly', null, serial('2027-01-04T08:00:00'), 'Unpaid']], Budget: [['Category'], ['Food', 2000]],
  Settings: [['Key'], ['dailyPay', 645], ['prefs', '{"setup":1}']], 'Accounts - other': [['ID'], ['A001', 'Cash', 'Not mine', 'Not mine', 999, 999]], ...over,
});
