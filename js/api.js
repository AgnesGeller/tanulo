const URL = 'https://wojgdfojupnfldrmqaht.supabase.co';
const KEY = 'sb_publishable_sN7FyjIcTYuhQIMomkzkjA_v4xp3N78';
const SESSION_KEY = 'tanulo-session-v1';
export const LOGIN_NAMES = Object.freeze([
  ['adam','Ádám'],['agi','Ági'],['attila','Attila'],['bendeguz','Bendegúz'],['gabor','Gábor'],['gyula','Gyula'],['mark','Márk'],['tamas','Tamás'],['zoltan','Zoltán']
]);
const newAccounts = new Set(['gyula','zoltan']);
let session = null;
let refreshPromise = null;
try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { /* A felhasználó újra beléphet. */ }
function saveSession(value) {
  session=value;
  try { if(value)localStorage.setItem(SESSION_KEY,JSON.stringify(value));else localStorage.removeItem(SESSION_KEY); }
  catch { /* Korlátozott tárolásnál a belépés az oldal bezárásáig él. */ }
}
export function hasSession() { return Boolean(session?.access_token && session?.refresh_token); }
async function request(path, body, accessToken) {
  let response;
  try {
    response=await fetch(`${URL}${path}`,{method:'POST',cache:'no-store',headers:{apikey:KEY,'Content-Type':'application/json',...(accessToken?{Authorization:`Bearer ${accessToken}`}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  } catch { throw new Error('A kapcsolat megszakadt. Ellenőrizd az internetet, és próbáld újra. A beküldést biztonságosan ellenőrizzük.'); }
  let data; try { data=await response.json(); } catch { throw new Error('A szerver válasza nem olvasható. Próbáld újra később.'); }
  if(!response.ok) {
    const err=new Error(response.status===400 && path.includes('/auth/') ? 'A név vagy a PIN-kód nem megfelelő. Új hozzáférésért fordulj az irodához.' : response.status===429 ? 'Túl sok próbálkozás történt. Várj egy kicsit, majd próbáld újra.' : (['P0001','42501'].includes(data.code) ? data.message : 'A művelet nem sikerült. Próbáld újra később, vagy jelezd az irodának.'));
    if(data.code==='PGRST202'||data.code==='PGRST205') err.message='A céges jutalmazás még nem elérhető. Addig a szabad gyakorlás használható.';
    err.status=response.status; throw err;
  }
  return data;
}
export async function login(name,password) {
  if(!LOGIN_NAMES.some(([key])=>key===name)) throw new Error('Válaszd ki a neved.');
  const email=`${name}@${newAccounts.has(name)?'tanulo':'munkalap'}.diszkertek.hu`;
  const data=await request('/auth/v1/token?grant_type=password',{email,password});
  saveSession({...data,expires_at:Date.now()/1000+data.expires_in});
  try { return await rpc('state'); } catch(err) { saveSession(null); throw err; }
}
async function token(force=false) {
  if(!hasSession()) throw new Error('A céges jutalmazáshoz jelentkezz be.');
  if(!force && Number(session.expires_at)>Date.now()/1000+60) return session.access_token;
  if(!refreshPromise) refreshPromise=(async()=>{
    try { const data=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token}); saveSession({...data,expires_at:Date.now()/1000+data.expires_in}); return session.access_token; }
    catch(err) { if(err.status===400||err.status===401) saveSession(null); throw err; }
    finally { refreshPromise=null; }
  })();
  return refreshPromise;
}
export async function rpc(action,payload={}) {
  const body={p_action:action,p_payload:payload};
  try { return await request('/rest/v1/rpc/tanulo_api',body,await token()); }
  catch(err) { if(err.status!==401) throw err; return request('/rest/v1/rpc/tanulo_api',body,await token(true)); }
}
export async function logout() {
  const old=session; saveSession(null);
  if(old?.access_token) { try { await request('/auth/v1/logout',{scope:'local'},old.access_token); } catch { /* A helyi hozzáférés már megszűnt. */ } }
}
