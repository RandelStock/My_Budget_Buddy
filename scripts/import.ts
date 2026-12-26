import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { importWorkbook } from '../server/import-sheet.ts';
import { closeDb, dbPath } from '../server/db.ts';

const args = process.argv.slice(2), flags = args.filter(a => a.startsWith('--')), dryRun = flags.includes('--check');
const inData = existsSync('data') ? readdirSync('data').filter(f => /\.xlsx$/i.test(f) && f !== 'buyers.xlsx' && !f.startsWith('~$')) : [];
const file = args.find(a => !a.startsWith('--')) ?? (inData.length === 1 ? 'data/' + inData[0] : '');
const LABEL: Record<string, string> = { accounts: 'wallets', tx: 'transactions', sav: 'savings entries', debts: 'debts', bills: 'bills', hold: 'holdings' };
if (!file || !existsSync(file)) {
  console.error(file ? `I can’t find ${file}.` : inData.length ? `There are ${inData.length} Excel files in data. Say which one: npm run import -- "data/<file>.xlsx"` : 'Put your workbook in the data folder, then run: npm run import');
  process.exit(1);
}
try {
  const r = importWorkbook(readFileSync(file), { dryRun, replace: flags.includes('--replace') });
  console.log(dryRun ? 'Check only. Nothing was saved.\n' : `Imported into ${dbPath()}\n`);
  console.log(r.counts.map(([k, n]) => `  ${String(n).padStart(5)} ${LABEL[k]}`).join('\n'));
  console.log(`\nAll ${r.checks.length} checks match your sheet, including every wallet balance and debt payment.`);
  if (r.zone[0] !== r.zone[1]) console.log(`Dates corrected: the sheet uses ${r.zone[0]} time and showed them early. They are now ${r.zone[1]} dates.`);
  r.warnings.forEach(w => console.log('Note: ' + w));
  if (r.backup) console.log(`Your earlier records are backed up in ${r.backup}`);
} catch (e) { console.error((e as Error).name === 'UserError' ? (e as Error).message : e); process.exitCode = 1; } finally { closeDb(); }
