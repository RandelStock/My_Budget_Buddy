import { adminReset } from '../server/auth.ts';
import { closeDb } from '../server/db.ts';

const r = adminReset();
console.log(r ? `Username: ${r.username}\nTemporary password: ${r.temp}\nLog in with it, then choose a new password.` : 'There is no account yet. Open the app and create one.');
closeDb();
