/* ===== LOOK ENGINE: Material Symbols icons + custom colors =====
   Every emoji the app prints is swapped for a Material Symbols icon (default set below).
   The Settings > Icons and Settings > Colors tabs edit BBL.ico and BBL.col. */
(function(){
var FE=/\uFE0F/g,PLAY="\u25B6\uFE0F",B=window.BBL={};
B.slots=[
["Bottom menu",[["🏠","home","Home (also the Home goal)"],["📒","menu_book","Activity"],["➕","add","Add a record"],["👛","account_balance_wallet","Money & wallets"],["📊","bar_chart","Reports"],["🧭","explore","Plan"],["🐾","pets","Holdings"]]],
["Top bar & account",[["🔔","notifications","Notifications bell"],["❓","help","Help"],["⚙️","settings","Settings"],["👤","person","Your name"],["🚪","logout","Log out"],["👁️","visibility","Show password"],["🙈","visibility_off","Hide password"],["🔒","lock","Privacy lock"],["🔓","lock_open","Unlocked"],["🔑","key","Recovery code"],["🔐","lock_person","Password changed"],["🛡️","shield","Protection"]]],
["Money",[["💰","paid","Money bag (income & payday)"],["💵","payments","Cash"],["💸","money_off","Money spent"],["💳","credit_card","Card & debts"],["🏦","account_balance","Bank"],["🫙","money_bag","Savings (also a goal)"],["🪙","toll","Coin"],["💎","diamond","Item value"],["💱","currency_exchange","Buyer prices"],["📈","trending_up","Going up"],["📉","trending_down","Going down"],["💼","work","Job & income"],["🧾","receipt_long","Bills & receipts"],["🔁","repeat","Repeating"],["🎯","target","Goals & plans"],["➗","call_split","Split my income"]]],
["Dates & notes",[["📅","calendar_month","Calendar & dates"],["🗓️","event","Your month"],["📜","history","Plan history"],["📝","edit_note","Notes"],["📋","content_copy","Copy"],["🏷️","sell","Tag"],["🗂️","dashboard_customize","Customize tabs"],["🎛️","tune","Adjust"]]],
["Buttons & actions",[["✏️","edit","Edit"],["🗑️","delete","Delete"],["💾","save","Save"],["🔄","sync","Refresh"],["⬆️","upload","Save backup"],["⬇️","download","Restore backup"],["🔍","search","Search"],["✕","close","Close"],["✓","check","Tick"],["✅","check_circle","Done / success"],["⬜","check_box_outline_blank","Not done yet"],["➖","remove","Minus"],["🔗","link","Link"],["📂","folder_open","Open file"],["✂️","content_cut","Cut"],["⏭️","skip_next","Skip"],[PLAY,"play_arrow","Play (replay tour)"],["▶","arrow_right","Move down / expand"],["◀","arrow_left","Move up"],["↩️","undo","Undo / restore"],["↕️","swap_vert","Sort"],["⇄","swap_horiz","Transfer"]]],
["Cheers & tips",[["✨","auto_awesome","Sparkle (suggest, unplanned)"],["🎉","celebration","Celebrate"],["🚀","rocket_launch","Get started"],["👋","waving_hand","Hello"],["💪","fitness_center","Strong password"],["⚠️","warning","Warning"],["⚡","bolt","Quick"],["⏰","alarm","Reminder"],["💡","lightbulb","Tip"],["🏆","emoji_events","Trophy"],["🌱","eco","Just starting"]]],
["Appearance & settings",[["🌗","contrast","Appearance"],["☀️","light_mode","Light mode"],["🌙","dark_mode","Dark mode"],["📱","smartphone","This phone / Auto"],["🎨","palette","Colors tab"],["🔣","category","Icons tab"]]],
["Goal icons",[["🛟","sos","Emergency fund"],["🎓","school","School"],["💻","computer","Computer"],["✈️","flight","Trip"],["🎁","redeem","Gift"],["🏍️","two_wheeler","Motorcycle"],["🩺","stethoscope","Health"],["💍","favorite","Ring / love"],["🎮","sports_esports","Games"],["🛒","shopping_cart","Shopping"],["🛠️","build","Tools"]]]
];
B.def={};B.flat=[];
B.slots.forEach(function(g){g[1].forEach(function(s){var k=s[0]===PLAY?s[0]:s[0].replace(FE,"");B.def[k]=s[1];B.flat.push({k:k,d:s[1],l:s[2]})})});
function ld(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}}
function sv(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function clean(l){var o={ico:{},col:{light:{},dark:{},cats:{},pal:{}}};l=l||{};
 var ic=l.icons||l.ico||{};Object.keys(ic).forEach(function(k){if(B.def[k]!==undefined&&/^[a-z0-9_]{1,60}$/.test(ic[k]))o.ico[k]=ic[k]});
 var c=l.colors||l.col||{};
 ["light","dark"].forEach(function(m){var s=c[m]||{};Object.keys(s).forEach(function(k){if(/^--[a-z0-9]{1,12}$/.test(k)&&/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(s[k]))o.col[m][k]=s[k]})});
 ["cats","pal"].forEach(function(m){var s=c[m]||{};Object.keys(s).forEach(function(k){if(/^[\w\/ ]{1,30}$/.test(k)&&/^#[0-9a-fA-F]{6}$/.test(s[k]))o.col[m][k]=s[k]})});
 return o}
var init=clean({icons:ld("bb_icons"),colors:ld("bb_colors")});
B.ico=init.ico;B.col=init.col;
B.save=function(){sv("bb_icons",B.ico);sv("bb_colors",B.col)};
B.name=function(k){return B.ico[k]||B.def[k]};

/* ---- emoji -> icon swap ---- */
var keys=Object.keys(B.def).sort(function(a,b){return b.length-a.length});
var src=keys.map(function(k){return k+(k.indexOf("\uFE0F")<0?"\uFE0F?":"")}).join("|");
var RE=new RegExp(src,"g"),RT=new RegExp(src),SK={SCRIPT:1,STYLE:1,TEXTAREA:1,TITLE:1,NOSCRIPT:1};
function bad(p){return !p||SK[p.nodeName]||(p.classList&&p.classList.contains("msi"))}
function one(n){var p=n.parentNode;if(!p)return;var t=n.nodeValue;if(!RT.test(t))return;
 if(p.nodeName=="OPTION"){   // dropdowns can only show plain text: keep the real value, and never leave an option blank
  var v=t.replace(RE,"").replace(/^\s+/,"");if(!v.trim())return;
  if(!p.hasAttribute("value"))p.setAttribute("value",p.value);n.nodeValue=v;return}
 var f=document.createDocumentFragment(),last=0,m;RE.lastIndex=0;
 while((m=RE.exec(t))){var raw=m[0],k=B.def[raw]!==undefined?raw:raw.replace(FE,""),nm=B.name(k);
  if(m.index>last)f.appendChild(document.createTextNode(t.slice(last,m.index)));
  if(nm){var s=document.createElement("span");s.className="msi";s.setAttribute("aria-hidden","true");s.setAttribute("data-k",k);s.textContent=nm;f.appendChild(s)}else f.appendChild(document.createTextNode(raw));
  last=m.index+raw.length}
 if(last<t.length)f.appendChild(document.createTextNode(t.slice(last)));
 p.replaceChild(f,n)}
function conv(r){if(!r)return;
 if(r.nodeType==3){if(!bad(r.parentNode))one(r);return}
 if(r.nodeType!=1||bad(r))return;
 var w=document.createTreeWalker(r,4,null),a=[],n;
 while((n=w.nextNode())){if(!bad(n.parentNode)&&RT.test(n.nodeValue))a.push(n)}
 a.forEach(one)}
B.convert=conv;
new MutationObserver(function(rs){for(var i=0;i<rs.length;i++){var r=rs[i];if(r.type=="characterData")conv(r.target);else for(var j=0;j<r.addedNodes.length;j++)conv(r.addedNodes[j])}}).observe(document,{childList:true,subtree:true,characterData:true});
document.addEventListener("DOMContentLoaded",function(){conv(document.body)});
B.refresh=function(){var a=document.querySelectorAll(".msi[data-k]");for(var i=0;i<a.length;i++){var nm=B.name(a[i].getAttribute("data-k"));if(nm&&a[i].textContent!=nm)a[i].textContent=nm}};

/* ---- palette -> CSS variables ---- */
var st=document.createElement("style");st.id="bbLook";document.head.appendChild(st);
function blk(sel,o){var k=Object.keys(o);return k.length?sel+"{"+k.map(function(x){return x+":"+o[x]}).join(";")+"}":""}
B.apply=function(){var base={"--i-pd":'"'+B.name("💰")+'"',"--i-bd":'"'+B.name("🧾")+'"'},L={};
 Object.keys(B.col.light).forEach(function(k){L[k]=B.col.light[k]});Object.keys(base).forEach(function(k){L[k]=base[k]});
 st.textContent=blk(":root",L)+blk(":root[data-theme=dark]",B.col.dark)};
B.exportLook=function(){return{icons:B.ico,colors:B.col}};
B.importLook=function(l){if(!l)return;var o=clean(l);B.ico=o.ico;B.col=o.col;B.save();B.apply();B.refresh();if(B.onCats)B.onCats()};
B.apply();
})();
