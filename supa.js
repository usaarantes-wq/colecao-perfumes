/* Ponte Supabase: dá ao app a mesma interface window.claude.use(...) que ele usava no Claude.
   Login por link no e-mail, dados na tabela docs (só o dono vê), fotos no bucket privado "fotos". */
(function(){
const SB_URL='https://wofgxkayyqykogxnzapq.supabase.co',SB_KEY='sb_publishable_JSTrOXKkF8jSqMTH6HAX6g_nC20xTBY';
// Lê o retorno do link do e-mail ANTES de o app mexer no endereço (#...)
const H=new URLSearchParams(location.hash.slice(1));
const back={at:H.get('access_token'),rt:H.get('refresh_token'),err:H.get('error_description')};
if(back.at||back.err)history.replaceState(null,'',location.pathname+location.search);
// Sessão guardada em dois lugares (localStorage + IndexedDB): o iPhone às vezes perde um deles no app da Tela de Início
const SKEY='sb-wofgxkayyqykogxnzapq-auth-token';
const IDB=(()=>{let p;const db=()=>p||(p=new Promise((ok,no)=>{try{const r=indexedDB.open('scentavie',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}}));
  const tx=(m,f)=>db().then(d=>new Promise((ok,no)=>{const t=d.transaction('kv',m),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>no(t.error)}));
  return{get:k=>tx('readonly',s=>s.get(k)).catch(()=>null),set:(k,v)=>tx('readwrite',s=>s.put(v,k)).catch(()=>{}),del:k=>tx('readwrite',s=>s.delete(k)).catch(()=>{})}})();
const STORE={getItem:async k=>{let v=null;try{v=localStorage.getItem(k)}catch(e){}if(v==null){v=await IDB.get(k);if(v!=null)try{localStorage.setItem(k,v)}catch(e){}}return v??null},
  setItem:async(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}await IDB.set(k,v)},
  removeItem:async k=>{try{localStorage.removeItem(k)}catch(e){}await IDB.del(k)}};
const alog=(ev,x)=>{try{const L=JSON.parse(localStorage.getItem('mc_authlog')||'[]');L.push([new Date().toISOString().slice(5,16),ev,String(x||'').slice(0,80)]);localStorage.setItem('mc_authlog',JSON.stringify(L.slice(-20)))}catch(e){}};
const sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storage:STORE,storageKey:SKEY}});
window.SB=sb;
const BLOB=new Map();window.blobSrc=id=>BLOB.get(id)||'';
window.PERFIL={nome:'',cidade:'',email:''};
let readyRes;const ready=new Promise(r=>readyRes=r);let uid=null,started=false;

// ---------- telas de entrada ----------
const css=`#lg{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(120% 90% at 50% 0%,#17392c 0%,#0F2A20 55%,#0b2019 100%);color:#F7F1E6;font:15px/1.5 Figtree,system-ui,sans-serif}
#lg .bx{width:100%;max-width:380px;background:#143327;border:1px solid rgba(247,241,230,.12);border-radius:20px;padding:26px 22px;box-shadow:0 10px 40px rgba(0,0,0,.35)}
#lg h1{font:700 24px/1.15 Outfit,system-ui,sans-serif;margin:0 0 6px}#lg p{color:#C5CFC8;margin:0 0 16px}
#lg label{display:block;font-size:13px;color:#C5CFC8;margin:12px 0 5px}
#lg input{width:100%;box-sizing:border-box;padding:13px 14px;border-radius:12px;border:1px solid rgba(247,241,230,.2);background:#0F2A20;color:#F7F1E6;font-size:16px}
#lg button{width:100%;margin-top:16px;padding:13px;border:0;border-radius:12px;background:#F7F1E6;color:#0F2A20;font-weight:700;font-size:16px;cursor:pointer}
#lg button.sec{background:transparent;color:#F7F1E6;border:1px solid rgba(247,241,230,.25);font-weight:500;font-size:14px;margin-top:10px}
#lg form{display:block;margin:0;padding:0;grid-template-columns:none}#lg label,#lg input,#lg button{display:block;width:100%;max-width:none;flex:none;grid-column:auto}
#lg .lgl{font-size:12.5px;color:#C5CFC8;margin:14px 0 0;text-align:center}#lg .lgl a{color:#E3C98F}
#lg .brand{display:block;width:150px;height:auto;margin:0 auto 14px}#lg .brand+p{text-align:center}
#lg .er{color:#ffb36b;font-size:14px;margin-top:10px;min-height:1em}#lg .ok{font-size:44px;text-align:center;margin-bottom:4px}`;
function box(html){let o=document.getElementById('lg');if(!o){const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);o=document.createElement('div');o.id='lg';document.body.appendChild(o)}o.innerHTML='<div class="bx">'+html+'</div>';return o}
function close(){const o=document.getElementById('lg');if(o)o.remove()}
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function errPt(e){const m=(e&&(e.message||e.error_description||e))+'';
  const sec=m.match(/after (\d+) seconds?/i);if(sec)return 'Aguarde '+sec[1]+' segundos para pedir outro e-mail.';
  if(/rate limit|too many/i.test(m))return 'O limite de e-mails por hora foi atingido. Tente de novo mais tarde.';
  if(/not authorized|authorized/i.test(m))return 'Este e-mail ainda não pode receber o acesso (cadastro em teste).';
  if(/token.*(expired|invalid)|otp.*(expired|invalid)|expired.*otp/i.test(m))return 'Código errado ou vencido. Confira ou peça outro.';
  if(/invalid.*email|email.*invalid/i.test(m))return 'Esse e-mail não parece certo.';
  if(/expired|invalid.*(link|token)|otp/i.test(m))return 'O link expirou ou já foi usado. Peça um novo.';
  if(/fetch|network/i.test(m))return 'Sem conexão com o servidor. Confira sua internet.';return m}
function showLogin(msg){const last=localStorage.getItem('mc_email')||'';
  const velho=(navigator.standalone||matchMedia('(display-mode: standalone)').matches)&&!/(^|\.)scentavie\.com$/.test(location.hostname)&&!/^(localhost|127\.)/.test(location.hostname);
  const o=box(`<img class="brand" src="logo-login.svg" alt="Scentavie" width="150" height="156">${velho?'<p class="er">Este ícone é do endereço antigo. Abra scentavie.com no Safari e adicione à Tela de Início de novo, para o app lembrar do seu login.</p>':''}<p>Entre com seu e-mail. Mandamos um código para você entrar, sem senha.</p>
  <form id="lgF"><label for="lgE">Seu e-mail</label><input id="lgE" type="email" autocomplete="email" inputmode="email" required value="${esc(last)}" placeholder="voce@exemplo.com">
  <button type="submit">Enviar código de acesso</button><div class="er" id="lgR">${esc(msg||'')}</div></form><p class="lgl">Ao entrar, você concorda com os <a href="terms.html" target="_blank" rel="noopener">Termos de Uso</a> e a <a href="privacy.html" target="_blank" rel="noopener">Política de Privacidade</a>.</p>`);
  o.querySelector('#lgF').onsubmit=async e=>{e.preventDefault();const em=o.querySelector('#lgE').value.trim().toLowerCase(),b=o.querySelector('button');b.disabled=true;b.textContent='Enviando…';
    const {error}=await sb.auth.signInWithOtp({email:em,options:{emailRedirectTo:location.origin+location.pathname,shouldCreateUser:true,data:{lang:window.LANG||'en'}}});
    if(error){b.disabled=false;b.textContent='Enviar código de acesso';o.querySelector('#lgR').textContent=errPt(error);return}
    localStorage.setItem('mc_email',em);
    showCode(em)}}
function showCode(em,msg){const o=box(`<div class="ok">📬</div><h1>Confira seu e-mail</h1><p>Mandamos para <b>${esc(em)}</b> um código de 6 dígitos. Digite aqui, ou toque no link do e-mail neste mesmo aparelho. Olhe também o spam.</p>
  <form id="cdF"><label for="cdI">Código</label><input id="cdI" inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9]*" placeholder="123456" required>
  <button type="submit">Entrar</button><div class="er" id="cdR">${esc(msg||'')}</div></form><button class="sec" id="lgB" type="button">Usar outro e-mail ou pedir de novo</button>`);
  o.querySelector('#lgB').onclick=()=>showLogin();
  o.querySelector('#cdF').onsubmit=async e=>{e.preventDefault();const t=o.querySelector('#cdI').value.replace(/\D/g,''),b=o.querySelector('#cdF button');b.disabled=true;b.textContent='Entrando…';
    const {data,error}=await sb.auth.verifyOtp({email:em,token:t,type:'email'});
    if(error||!data.session){b.disabled=false;b.textContent='Entrar';o.querySelector('#cdR').textContent=errPt(error||'Código errado ou vencido.');return}
    entrou(data.session)}}
function showPerfil(){return new Promise(res=>{const o=box(`<h1>Bem-vindo! 👋</h1><p>Só duas coisas para personalizar o app.</p>
  <form id="pfF"><label for="pfN">Como você quer ser chamado?</label><input id="pfN" required maxlength="40" autocomplete="given-name" value="${esc(PERFIL.nome)}">
  <label for="pfC">Onde você está? É para a sugestão do dia combinar com o clima.</label>${window.pedirLocal22&&navigator.geolocation?'<button class="sec" id="pfG" type="button" style="margin-top:2px">📍 Usar minha localização</button>':''}<input id="pfC" maxlength="60" autocomplete="address-level2" value="${esc(PERFIL.cidade)}" placeholder="Ou digite a cidade" style="margin-top:10px">
  <button type="submit">Começar</button><div class="er" id="pfR"></div></form>`);
  const gb=o.querySelector('#pfG');if(gb)gb.onclick=async()=>{const R=o.querySelector('#pfR');R.textContent='';gb.disabled=true;gb.textContent='Procurando…';try{await window.pedirLocal22();gb.textContent='✓ Localização pronta'}catch(e){gb.textContent='📍 Usar minha localização';gb.disabled=false;R.textContent=e.message}};
  o.querySelector('#pfF').onsubmit=async e=>{e.preventDefault();const nome=o.querySelector('#pfN').value.trim(),cidade=o.querySelector('#pfC').value.trim();
    const {error}=await sb.from('profiles').upsert({id:uid,nome,cidade});if(error){o.querySelector('#pfR').textContent=errPt(error);return}
    PERFIL.nome=nome;PERFIL.cidade=cidade;res()}})}

async function entrou(session){if(started)return;started=true;uid=session.user.id;PERFIL.email=session.user.email||'';
  try{const lg=window.LANG||'en';if((session.user.user_metadata||{}).lang!==lg)sb.auth.updateUser({data:{lang:lg}}).catch(()=>{})}catch(e){}
  try{const {data}=await sb.from('profiles').select('nome,cidade').eq('id',uid).maybeSingle();if(data){PERFIL.nome=data.nome||'';PERFIL.cidade=data.cidade||''}}catch(e){}
  PERFIL.plano='gratis';PERFIL.admin=false;PERFIL.ate=null;PERFIL.cancela=false;try{const {data:pl}=await sb.from('planos').select('*').eq('user_id',uid).maybeSingle();if(pl){PERFIL.admin=!!pl.admin;PERFIL.ate=pl.ate||null;PERFIL.cancela=!!pl.cancela;PERFIL.anual=!!(pl.stripe_sub&&pl.ate&&new Date(pl.ate)-Date.now()>45*864e5);PERFIL.plano=pl.ate&&new Date(pl.ate)<new Date()?'gratis':(pl.plano||'gratis')}}catch(e){}
  if(!PERFIL.nome)await showPerfil();
  close();readyRes(uid);visto(session.user)}
// último acesso (user_metadata.visto, 1x/dia): o radar pausa o plano Grátis após 15 dias sem abrir o app; abrir reativa
function visto(u){try{const md=u.user_metadata||{},hoje=new Date().toISOString().slice(0,10),ant=md.visto||'';if(ant===hoje)return;
  sb.auth.updateUser({data:{visto:hoje}}).catch(()=>{});
  const pago=PERFIL.admin||PERFIL.plano!=='gratis';
  if(!pago&&ant&&(Date.parse(hoje)-Date.parse(ant))>15*864e5){const L=window.LANG||'en';
    const m={pt:'Seu radar estava pausado por falta de uso e voltou a funcionar.',es:'Tu radar estaba en pausa por falta de uso y volvió a funcionar.',en:'Your radar was paused for inactivity and is running again.'}[L]||'';
    setTimeout(()=>{try{window.toast&&window.toast(m)}catch(e){}},1500);
    if(window.radarAgora)window.radarAgora().catch(()=>{})}}catch(e){}}
window.adminUsuarios=async()=>{const {data,error}=await sb.rpc('admin_usuarios');if(error)throw error;return data||[]};
window.adminDarPlano=async(alvo,novo,dias)=>{const {error}=await sb.rpc('admin_dar_plano',{alvo,novo,dias:dias==null?null:dias});if(error)throw error};
window.excluirConta=async()=>{const r=await fetch(SB_URL+'/functions/v1/stripe',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({acao:'excluir_conta',confirmar:'EXCLUIR'})});
  const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw new Error(j.erro||('erro '+r.status));
  try{await sb.auth.signOut({scope:'local'})}catch(e){}try{Object.keys(localStorage).filter(k=>/^(mc_|sb-)/.test(k)).forEach(k=>localStorage.removeItem(k))}catch(e){}try{indexedDB.deleteDatabase('scentavie')}catch(e){}return true};
window.sairConta=async()=>{try{await sb.auth.signOut()}catch(e){}location.replace(location.pathname)};
window.salvarPerfil=async(nome,cidade)=>{const {error}=await sb.from('profiles').upsert({id:uid,nome,cidade});if(error)throw error;PERFIL.nome=nome;PERFIL.cidade=cidade};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-sair]');if(b){e.preventDefault();window.sairConta()}});

async function boot(){
  if(back.err){showLogin(errPt(back.err));return}
  if(back.at&&back.rt){const {data,error}=await sb.auth.setSession({access_token:back.at,refresh_token:back.rt});if(error){showLogin(errPt(error));return}return entrou(data.session)}
  let session=null;try{({data:{session}}=await sb.auth.getSession())}catch(e){alog('getSession',e&&e.message)}
  if(!session){ // tem sessão guardada mas a renovação falhou (ex.: celular abrindo sem internet): tenta de novo antes de pedir o e-mail
    let rt=null;try{rt=JSON.parse(await STORE.getItem(SKEY)||'null')?.refresh_token}catch(e){}
    for(let i=0;rt&&!session&&i<4;i++){
      if(!navigator.onLine)await new Promise(r=>{addEventListener('online',r,{once:true});setTimeout(r,8000)});
      const {data,error}=await sb.auth.refreshSession({refresh_token:rt});session=data&&data.session;
      if(!session){alog('refresh',error&&error.message);if(error&&/invalid|not found|already used|revoked|expired/i.test(error.message||''))break;await new Promise(r=>setTimeout(r,1500*(i+1)))}}}
  if(session)return entrou(session);
  try{if(window.guiaAntes)await window.guiaAntes()}catch(e){} // cliente novo no celular: ensina a pôr o ícone antes do login (no iPhone o login do Safari não passa para o ícone)
  showLogin()}
sb.auth.onAuthStateChange((ev,s)=>{if(ev!=='TOKEN_REFRESHED'&&ev!=='INITIAL_SESSION')alog(ev,s?'com sessão':'sem sessão');if(ev==='SIGNED_OUT'&&started)location.replace(location.pathname)});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();

// ---------- fotos ----------
const DAY=86400;
async function signIds(ids){ids=[...new Set(ids.filter(i=>i&&!BLOB.has(i)))];for(let i=0;i<ids.length;i+=100){const part=ids.slice(i,i+100);
  const {data,error}=await sb.storage.from('fotos').createSignedUrls(part.map(x=>uid+'/'+x),7*DAY);if(error){console.warn(error);continue}
  (data||[]).forEach((r,j)=>{if(r&&r.signedUrl)BLOB.set(part[j],r.signedUrl)})}}
const fotoIds=list=>list.flatMap(d=>d?[d.fotoAsset,d.foto2Asset]:[]);
const assets={async upload(blob){const ext=/png/.test(blob.type)?'png':/webp/.test(blob.type)?'webp':'jpg';const name=crypto.randomUUID()+'.'+ext;
  const {error}=await sb.storage.from('fotos').upload(uid+'/'+name,blob,{contentType:blob.type||'image/jpeg',upsert:false});if(error)throw new Error(errPt(error));
  await signIds([name]);return {id:name}}};

// ---------- banco (mesma forma do db do Claude) ----------
function makeCol(){const docs=new Map(),ver=new Map(),subs=[];let first=true,busy=null;
  const emit=ch=>{const s={empty:docs.size===0,size:docs.size,metadata:{fromCache:false,hasPendingWrites:false},docChanges:()=>ch.map(c=>({type:c.type,doc:{id:c.id,exists:c.type!=='removed',data:()=>c.data}}))};subs.forEach(([f])=>{try{f(s)}catch(e){console.error(e)}})};
  async function pages(cols){const out=[];for(let f=0;;f+=1000){const {data,error}=await sb.from('docs').select(cols).order('id').range(f,f+999);if(error)throw error;out.push(...data);if(data.length<1000)break}return out}
  async function fetchAll(){const out=new Map();
    if(first||!docs.size){(await pages('id,data,atualizado')).forEach(r=>{out.set(r.id,r.data);ver.set(r.id,r.atualizado)});return out}
    const L=await pages('id,atualizado'),muda=L.filter(r=>!docs.has(r.id)||ver.get(r.id)!==r.atualizado).map(r=>r.id);
    L.forEach(r=>{if(docs.has(r.id))out.set(r.id,docs.get(r.id))});
    for(let i=0;i<muda.length;i+=100){const {data,error}=await sb.from('docs').select('id,data,atualizado').in('id',muda.slice(i,i+100));if(error)throw error;data.forEach(r=>{out.set(r.id,r.data);ver.set(r.id,r.atualizado)})}
    return out}
  async function sync(){if(busy)return busy;busy=(async()=>{try{const all=await fetchAll();await signIds(fotoIds([...all.values()]));const ch=[];
    all.forEach((d,id)=>{const o=docs.get(id);if(!o)ch.push({type:'added',id,data:d});else if(JSON.stringify(o)!==JSON.stringify(d))ch.push({type:'modified',id,data:d})});
    docs.forEach((d,id)=>{if(!all.has(id)){ch.push({type:'removed',id});ver.delete(id)}});
    ch.forEach(c=>c.type==='removed'?docs.delete(c.id):docs.set(c.id,c.data));if(ch.length||first)emit(ch);first=false}
    catch(e){subs.forEach(([,er])=>er&&er({code:e.code||e.message||'erro'}))}finally{busy=null}})();return busy}
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!first)sync()});
  setInterval(()=>{if(document.visibilityState==='visible')sync()},5*60*1000);
  const put=async(id,data)=>{const had=docs.has(id);const {data:rw,error}=await sb.from('docs').upsert({user_id:uid,id,data},{onConflict:'user_id,id'}).select('atualizado');if(error)throw error;docs.set(id,data);ver.set(id,rw&&rw[0]?rw[0].atualizado:null);await signIds(fotoIds([data]));emit([{type:had?'modified':'added',id,data}])};
  return {_sync:sync,onSnapshot(fn,er){subs.push([fn,er]);sync();return()=>{const i=subs.findIndex(x=>x[0]===fn);if(i>=0)subs.splice(i,1)}},
    doc(id){id=String(id);return {id,
      set:d=>put(id,JSON.parse(JSON.stringify(d))),
      async update(p){const o=docs.get(id);if(!o)throw {code:'not-found'};return put(id,Object.assign({},o,JSON.parse(JSON.stringify(p))))},
      async get(){const o=docs.get(id);return {id,exists:!!o,data:()=>o}},
      async delete(){const {error}=await sb.from('docs').delete().eq('id',id);if(error)throw error;ver.delete(id);if(docs.delete(id))emit([{type:'removed',id}])}}}}}

// ---------- fotos da internet: busca, download e recorte do fundo ----------
async function tok(){const {data:{session}}=await sb.auth.getSession();if(!session)throw new Error('Entre de novo');return session.access_token}
window.buscarFotos=async q=>{const r=await fetch(SB_URL+'/functions/v1/fotos',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({q})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erro||('erro '+r.status));return j.imgs||[]};
window.baixarFoto=async url=>{const r=await fetch(SB_URL+'/functions/v1/fotos',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({url})});
  if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.erro||('erro '+r.status))}return r.blob()};
// Código de barras → títulos que as lojas usam para ele (o app acha o perfume na base)
window.codigoReq=async ean=>{const r=await fetch(SB_URL+'/functions/v1/fotos',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({ean})});
  const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.erro||('erro '+r.status));if(r.status===429)e.code='limite';throw e}return j};
// Tira o fundo liso (branco/cinza claro) ligado às bordas, corta as sobras e devolve PNG com transparência.
window.recortarFundo=async blob=>{const bmp=await createImageBitmap(blob);const M=900,k=Math.min(1,M/Math.max(bmp.width,bmp.height));
  const W=Math.round(bmp.width*k),H=Math.round(bmp.height*k),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bmp,0,0,W,H);
  const im=x.getImageData(0,0,W,H),d=im.data,N=W*H;
  // cor do fundo = mediana dos pixels da borda
  const bd=[];for(let i=0;i<W;i++){bd.push(i,(H-1)*W+i)}for(let j=0;j<H;j++){bd.push(j*W,j*W+W-1)}
  const ch=o=>bd.map(p=>d[p*4+o]).sort((a,b)=>a-b)[bd.length>>1];const bg=[ch(0),ch(1),ch(2)];
  if(Math.min(...bg)<232||d[3]===0&&d[(N-1)*4+3]===0){return blob} // fundo escuro ou já transparente: mantém
  const dist=p=>{const a=p*4;return Math.max(Math.abs(d[a]-bg[0]),Math.abs(d[a+1]-bg[1]),Math.abs(d[a+2]-bg[2]))};
  const T=16,SOFT=34,seen=new Uint8Array(N),q=new Int32Array(N);let h=0,t=0;
  for(const p of bd){if(!seen[p]&&dist(p)<=T){seen[p]=1;q[t++]=p}}
  while(h<t){const p=q[h++],px=p%W;const nb=[px>0?p-1:-1,px<W-1?p+1:-1,p-W,p+W];for(const n of nb){if(n<0||n>=N||seen[n])continue;if(dist(n)<=T){seen[n]=1;q[t++]=n}}}
  if(t<N*0.05)return blob; // quase nada de fundo liso: não mexe
  for(let i=0;i<t;i++)d[q[i]*4+3]=0;
  // borda suave: vizinhos do fundo ficam semitransparentes conforme a distância da cor
  for(let i=0;i<t;i++){const p=q[i],px=p%W;for(const n of [px>0?p-1:-1,px<W-1?p+1:-1,p-W,p+W]){if(n<0||n>=N||seen[n])continue;const e=dist(n);if(e<SOFT){d[n*4+3]=Math.min(d[n*4+3],Math.round(255*(e-T)/(SOFT-T)))}}}
  x.putImageData(im,0,0);
  let x0=W,y0=H,x1=-1,y1=-1;for(let j=0;j<H;j++)for(let i=0;i<W;i++){if(d[(j*W+i)*4+3]>16){if(i<x0)x0=i;if(i>x1)x1=i;if(j<y0)y0=j;if(j>y1)y1=j}}
  if(x1<0)return blob;const pad=Math.round(Math.max(x1-x0,y1-y0)*0.04),cw=x1-x0+1+pad*2,chh=y1-y0+1+pad*2;
  const o=document.createElement('canvas');o.width=cw;o.height=chh;o.getContext('2d').drawImage(c,x0,y0,x1-x0+1,y1-y0+1,pad,pad,x1-x0+1,y1-y0+1);
  const wb=await new Promise(r=>o.toBlob(r,'image/webp',.9));if(wb&&wb.type==='image/webp')return wb; // WebP mantém a transparência e pesa ~5x menos
  return await new Promise(r=>o.toBlob(r,'image/png'))}; // navegador sem WebP (ex. Safari antigo): PNG como antes
window.stripeAcao=async acao=>{const r=await fetch(SB_URL+'/functions/v1/stripe',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({acao})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erro||('HTTP '+r.status));return j};
window.assinar=async(acao,plano,ciclo)=>{const r=await fetch(SB_URL+'/functions/v1/stripe',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({acao,plano,ciclo})});const j=await r.json().catch(()=>({}));if(!r.ok||!j.url)throw new Error(j.erro||('HTTP '+r.status));location.href=j.url};
window.radarAgora=async id=>{const r=await fetch(SB_URL+'/functions/v1/radar',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify(typeof id==='string'?{id}:{})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erro||('erro '+r.status));if(COL&&COL._sync)await COL._sync();return j};
// Promoções oficiais das lojas do radar (iguais para todos; quem grava é a tarefa das 7h/19h)
window.promosLojas=async()=>{const r=await fetch(SB_URL+'/functions/v1/promos',{headers:{apikey:SB_KEY}});if(!r.ok)throw new Error('HTTP '+r.status);return r.json()};
// IA (função "ia"): o app manda só o tipo e os dados; o texto do pedido fica no servidor
window.iaReq=async o=>{let b={...o,lang:window.LANG||'pt'};
  if(o.img instanceof Blob){const u8=new Uint8Array(await o.img.arrayBuffer());let t='';for(let i=0;i<u8.length;i+=32768)t+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));b.img=btoa(t)}
  const r=await fetch(SB_URL+'/functions/v1/ia',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify(b)});
  const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.erro||('erro '+r.status));e.code=j.codigo||('http'+r.status);throw e}return j};
let COL=null;
window.claude={use:async n=>{await ready;
  if(n==='db')return {collection:()=>COL||(COL=makeCol())};
  if(n==='user')return {id:async()=>uid,email:async()=>PERFIL.email};
  if(n==='assets')return assets;
  throw new Error('indisponível')}};
})();
