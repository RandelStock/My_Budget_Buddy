import * as a from './auth.ts';
import * as b from './budget.ts';
import { getBuyerPrices } from './buyers.ts';

// Everything the screens may call. Each one checks the login itself, except the ones used to log in.
export const actions = {
  signUp: a.signUp, logIn: a.logIn, resetWithCode: a.resetWithCode, logOut: a.logOut,
  changePassword: a.changePassword, newRecoveryCode: a.newRecoveryCode, setDisplayName: a.setDisplayName,
  getData: b.getData, saveAll: b.saveAll, getVer: b.getVer, getPhotos: b.getPhotos, savePhoto: b.savePhoto, getBuyerPrices,
};
