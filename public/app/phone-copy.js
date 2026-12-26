// ===== DATA COMES FROM THE SERVER (server/actions.ts), through api.js =====
// PHONECOPY only looks for records the earlier phone-only version left on this device. It never changes or deletes them.
const PHONECOPY={
 get(){try{const o=JSON.parse(localStorage.getItem("bb_data_v1")||"null");return o&&Array.isArray(o.tx)&&(o.tx.length||(o.accounts||[]).length)?o:null}catch(e){return null}},
 save(){const o=this.get();if(!o)return;const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify({app:"budget-buddy",format:1,saved:new Date().toISOString(),data:o},null,1)],{type:"application/json"}));a.download="budget-buddy-phone-records.json";document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}};
