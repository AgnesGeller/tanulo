const URL = 'https://wojgdfojupnfldrmqaht.supabase.co';
const KEY = 'sb_publishable_sN7FyjIcTYuhQIMomkzkjA_v4xp3N78';
const SESSION_KEY = 'tanulo-session-v2';
export const LOGIN_NAMES = Object.freeze([
  ['adam','Ádám'], ['agi','Ági'], ['attila','Attila'], ['bendeguz','Bendegúz'],
  ['gabor','Gábor'], ['gyula','Gyula'], ['mark','Márk'], ['tamas','Tamás'], ['zoltan','Zoltán']
]);
let session = null;
let refreshPromise = null;
let generation = 0;

function isOwnSession(value) {
  return Boolean(value?.access_token && value?.refresh_token &&
    value.user?.app_metadata?.tanulo_managed === true &&
    LOGIN_NAMES.some(([name]) => value.user.email === `${name}@tanulo.diszkertek.hu`));
}
try {
  // Csak a Tanuló korábbi helyi munkamenetét távolítjuk el; más app tárolójához nem nyúlunk.
  localStorage.removeItem('tanulo-session-v1');
  const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  if (isOwnSession(saved)) session = saved;
  else localStorage.removeItem(SESSION_KEY);
} catch { /* Korlátozott tárolásnál a bejelentkezés memóriában is működik. */ }

function saveSession(value) {
  session = value;
  if (!value) generation++;
  try {
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* A PIN-t soha nem tároljuk, a munkamenet az oldal bezárásáig élhet. */ }
}
export function hasSession() { return isOwnSession(session); }
export function sessionVersion() { return generation; }

async function request(path, body, accessToken) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let response;
  try {
    response = await fetch(`${URL}${path}`, {
      method:'POST', cache:'no-store', signal:controller.signal,
      headers:{apikey:KEY, 'Content-Type':'application/json', ...(accessToken ? {Authorization:`Bearer ${accessToken}`} : {})},
      body:JSON.stringify(body)
    });
  } catch {
    throw new Error('Nem sikerült kapcsolódni. Ellenőrizd az internetkapcsolatot, majd próbáld újra.');
  } finally { clearTimeout(timeout); }

  if (response.status === 204 && response.ok) return null;
  let data;
  try { data = await response.json(); }
  catch { throw new Error('A szerver válasza nem olvasható. Próbáld újra később.'); }
  if (!response.ok) {
    const code = data.code || data.error_code;
    const message = response.status === 429
      ? 'Túl sok próbálkozás történt. Várj egy kicsit, majd próbáld újra.'
      : path.includes('/auth/') && [400,401,422].includes(response.status)
        ? 'A Tanuló-PIN nem megfelelő. Ellenőrizd a kiválasztott nevet és a saját Tanuló-kódodat.'
        : ['P0001','42501'].includes(code)
          ? data.message
          : ['PGRST202','PGRST205'].includes(code)
            ? 'A Tanuló saját belépése még nincs beállítva. Addig szabadon gyakorolhatsz.'
            : 'A művelet nem sikerült. Próbáld újra később, vagy jelezd az irodának.';
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function loginReady(name) {
  if (!LOGIN_NAMES.some(([key]) => key === name)) return false;
  return (await request('/rest/v1/rpc/tanulo_login_ready', {p_login_name:name})) === true;
}

export async function login(name, pin) {
  if (!LOGIN_NAMES.some(([key]) => key === name)) throw new Error('Válaszd ki a neved.');
  if (!/^[0-9]{6,64}$/.test(pin)) throw new Error('A saját Tanuló-PIN-edet add meg, legalább 6 számjeggyel.');
  const attempt = ++generation;
  const ready = await loginReady(name);
  if (attempt !== generation) throw new Error('A belépési művelet megszakadt.');
  if (ready !== true) throw new Error('Ehhez a névhez még nincs beállítva saját Tanuló-PIN. A hozzáférést az iroda tudja aktiválni.');
  const email = `${name}@tanulo.diszkertek.hu`;
  const data = await request('/auth/v1/token?grant_type=password', {email, password:pin});
  if (attempt !== generation) throw new Error('A belépési művelet megszakadt.');
  if (!isOwnSession(data) || data.user.email !== email) throw new Error('Csak saját Tanuló-fiókkal jelentkezhetsz be.');
  saveSession({...data, expires_at:Date.now()/1000 + data.expires_in});
  try {
    const state = await rpc('state');
    if (attempt !== generation) throw new Error('A belépési művelet megszakadt.');
    return state;
  } catch (error) {
    if (attempt === generation) saveSession(null);
    throw error;
  }
}

async function token(force = false) {
  if (!hasSession()) throw new Error('A céges jutalmazáshoz a saját Tanuló-PIN-eddel jelentkezz be.');
  if (!force && Number(session.expires_at) > Date.now()/1000 + 60) return session.access_token;
  if (!refreshPromise) {
    const attempt = generation;
    const refreshToken = session.refresh_token;
    refreshPromise = (async () => {
      try {
        const data = await request('/auth/v1/token?grant_type=refresh_token', {refresh_token:refreshToken});
        if (attempt !== generation) throw new Error('Időközben kiléptél. Jelentkezz be újra.');
        if (!isOwnSession(data)) { saveSession(null); throw new Error('Érvénytelen Tanuló-munkamenet. Jelentkezz be újra.'); }
        saveSession({...data, expires_at:Date.now()/1000 + data.expires_in});
        return session.access_token;
      } catch (error) {
        if (attempt === generation && [400,401,403,422].includes(error.status)) saveSession(null);
        throw error;
      } finally { refreshPromise = null; }
    })();
  }
  return refreshPromise;
}
export async function rpc(action, payload = {}) {
  const body = {p_action:action, p_payload:payload};
  try { return await request('/rest/v1/rpc/tanulo_api', body, await token()); }
  catch (error) {
    if (error.status !== 401) throw error;
    return request('/rest/v1/rpc/tanulo_api', body, await token(true));
  }
}
export async function logout() {
  const old = session;
  saveSession(null);
  if (!isOwnSession(old)) return {revoked:true};
  try {
    await request('/auth/v1/logout?scope=local', {}, old.access_token);
    return {revoked:true};
  } catch (error) { return {revoked:[401,403].includes(error.status)}; }
}
