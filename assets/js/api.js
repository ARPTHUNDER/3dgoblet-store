/* 3D Goblet — tiny Supabase REST client (no external dependency) */
(function(){
  const C = window.DG_CONFIG || {};
  const URL = (C.supabaseUrl||'').replace(/\/$/,'');
  const KEY = C.publishableKey||'';
  const SESSION_KEY = 'dg-session-v1';

  function session(){ try{ return JSON.parse(localStorage.getItem(SESSION_KEY)||'null'); }catch(e){ return null; } }
  function setSession(s){ if(s) localStorage.setItem(SESSION_KEY,JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); }
  function clearSession(){ localStorage.removeItem(SESSION_KEY); }

  function headers(auth){
    const h = { apikey: KEY, 'Content-Type': 'application/json' };
    if(auth && session() && session().access_token) h.Authorization = 'Bearer ' + session().access_token;
    else h.Authorization = 'Bearer ' + KEY;
    return h;
  }

  async function req(path, opts){
    opts = opts||{};
    const res = await fetch(URL + path, {
      method: opts.method||'GET',
      headers: Object.assign(headers(opts.auth), opts.headers||{}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const text = await res.text();
    let data = null;
    try{ data = text ? JSON.parse(text) : null; }catch(e){ data = text; }
    if(!res.ok){
      const msg = (data && (data.message||data.error_description||data.msg||data.error)) || ('HTTP '+res.status);
      const err = new Error(msg); err.status = res.status; err.data = data; throw err;
    }
    return data;
  }

  /* ---- auth ---- */
  async function signIn(email, password){
    const r = await fetch(URL + '/auth/v1/token?grant_type=password', {
      method:'POST',
      headers:{ apikey:KEY, 'Content-Type':'application/json' },
      body: JSON.stringify({email, password})
    });
    const data = await r.json();
    if(!r.ok) throw new Error(data.error_description || data.msg || data.error || 'Sign-in failed');
    setSession({ access_token:data.access_token, refresh_token:data.refresh_token, expires_at:Date.now()+ (data.expires_in||3600)*1000 - 60000, email: data.user && data.user.email });
    return data;
  }
  async function refresh(){
    const s = session();
    if(!s || !s.refresh_token) return null;
    const r = await fetch(URL + '/auth/v1/token?grant_type=refresh_token', {
      method:'POST',
      headers:{ apikey:KEY, 'Content-Type':'application/json' },
      body: JSON.stringify({refresh_token:s.refresh_token})
    });
    if(!r.ok){ clearSession(); return null; }
    const d = await r.json();
    setSession({ access_token:d.access_token, refresh_token:d.refresh_token, expires_at:Date.now()+(d.expires_in||3600)*1000-60000, email:s.email });
    return d;
  }
  async function signOut(){
    const s = session();
    if(s && s.access_token){
      try{ await fetch(URL+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+s.access_token}}); }catch(e){}
    }
    clearSession();
  }
  async function ensureAuth(){
    const s = session();
    if(!s) return false;
    if(s.expires_at && Date.now() > s.expires_at){ const r = await refresh(); return !!r; }
    return true;
  }

  /* ---- data ---- */
  const select = (table, query) => req('/rest/v1/'+table+(query?('?'+query):''), {auth:true});
  const insert = (table, rows) => req('/rest/v1/'+table, {method:'POST', auth:true, headers:{Prefer:'return=representation'}, body:rows});
  const update = (table, query, patch) => req('/rest/v1/'+table+'?'+query, {method:'PATCH', auth:true, headers:{Prefer:'return=representation'}, body:patch});
  const remove = (table, query) => req('/rest/v1/'+table+'?'+query, {method:'DELETE', auth:true, headers:{Prefer:'return=minimal'}});
  const rpc = (fn, args) => req('/rest/v1/rpc/'+fn, {method:'POST', body:args||{}});

  /* public reads (anon) */
  const publicSelect = (table, query) => req('/rest/v1/'+table+(query?('?'+query):''), {auth:false});

  /* ---- storage ---- */
  async function upload(bucket, path, file){
    const res = await fetch(URL + '/storage/v1/object/' + bucket + '/' + encodeURI(path), {
      method:'POST',
      headers:{ apikey:KEY, Authorization:'Bearer '+((session()&&session().access_token)||KEY), 'x-upsert':'true', 'Content-Type': file.type||'application/octet-stream' },
      body: file
    });
    const text = await res.text();
    if(!res.ok){ let m=text; try{ m=JSON.parse(text).message||text; }catch(e){} throw new Error(m||('Upload failed '+res.status)); }
    if(bucket === 'product-images') return URL + '/storage/v1/object/public/' + bucket + '/' + encodeURI(path);
    return path;
  }


  async function signedUrl(bucket, path, expires){
    const r = await fetch(URL + '/storage/v1/object/sign/' + bucket + '/' + encodeURI(path), {
      method:'POST',
      headers: Object.assign(headers(true), {}),
      body: JSON.stringify({ expiresIn: expires||3600 })
    });
    const d = await r.json();
    if(!r.ok) throw new Error(d.message||d.error||'sign failed');
    return URL + '/storage/v1' + d.signedURL;
  }

  window.DG = { URL, KEY, signedUrl, signIn, signOut, session, ensureAuth, select, insert, update, remove, rpc, publicSelect, upload, clearSession };
})();
