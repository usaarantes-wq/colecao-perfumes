/* Ponte Supabase: dá ao app a mesma interface window.claude.use(...) que ele usava no Claude.
   Login por link no e-mail, dados na tabela docs (só o dono vê), fotos no bucket privado "fotos". */
(function(){
const SB_URL='https://wofgxkayyqykogxnzapq.supabase.co',SB_KEY='sb_publishable_JSTrOXKkF8jSqMTH6HAX6g_nC20xTBY';
// Lê o retorno do link do e-mail ANTES de o app mexer no endereço (#...)
const H=new URLSearchParams(location.hash.slice(1));
const back={at:H.get('access_token'),rt:H.get('refresh_token'),err:H.get('error_description'),gt:H.get('id_token'),gs:H.get('state'),ge:H.get('error')};
if(back.at||back.err||back.gs)history.replaceState(null,'',location.pathname+location.search);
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
const corta=s=>{const c=new AbortController();setTimeout(()=>c.abort(),s*1000);return c.signal}; // prazo: pedido sem resposta vira erro, não espera eterna
const espera=ms=>new Promise(r=>setTimeout(r,ms));
// o prazo vale também enquanto o login está sendo renovado (aí o pedido nem saiu e só cancelar não bastaria)
const com=(q,s)=>{const sig=typeof s==='number'?corta(s):s;return Promise.race([q.abortSignal(sig),new Promise((_,r)=>{const f=()=>r({code:'demorou',message:'demorou'});sig.aborted?f():sig.addEventListener('abort',f)})])};
// lê 1 linha com até 3 tentativas; ok=false quer dizer "não sei", nunca "não existe"
async function ler1(f){for(let i=0;i<3;i++){try{const {data,error}=await com(f(),10);if(!error)return {ok:true,data}}catch(e){}if(i<2)await espera(800*(i+1))}return {ok:false,data:null}}
const BLOB=new Map();window.blobSrc=id=>BLOB.get(id)||'';
// Links das fotos guardados no aparelho: com o mesmo link, o navegador reaproveita a foto já baixada (link novo = baixar tudo de novo)
const FKEY='mc_fotos',FURL=new Map();let fdono=null,ftm=null;
function lerLinks(){if(fdono===uid)return;fdono=uid;fprova=null;FURL.clear();BLOB.clear();try{const j=JSON.parse(localStorage.getItem(FKEY)||'null');
  if(j&&j.u===uid)for(const k in j.f){const [url,t]=j.f[k]||[];if(typeof url==='string'&&url.startsWith(SB_URL+'/storage/')&&t>Date.now()+864e5){FURL.set(k,[url,t]);BLOB.set(k,url)}}}catch(e){}
  if(FURL.size)fprova=provaLinks()} // só links com mais de 1 dia de validade
let fprova=null;
// abre 2 fotos guardadas; se as duas forem recusadas, os links perderam o valor: joga todos fora e pede novos
async function provaLinks(){const L=[...FURL.values()].slice(0,2).map(x=>x[0]),abre=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(1);i.onerror=()=>r(0);i.src=u;setTimeout(()=>r(1),4000)});
  const R=await Promise.all(L.map(abre));if(navigator.onLine&&!R.some(x=>x)){FURL.clear();BLOB.clear()}}
function guardaLinks(){clearTimeout(ftm);const d=uid;ftm=setTimeout(()=>{if(d!==uid||fdono!==d||!started)return;try{localStorage.setItem(FKEY,JSON.stringify({u:d,f:Object.fromEntries(FURL)}))}catch(e){try{localStorage.removeItem(FKEY)}catch(_){}}},300)}
window.PERFIL={nome:'',cidade:'',email:''};
let readyRes;const ready=new Promise(r=>readyRes=r);let uid=null,started=false;
// ---------- sem internet (Pacote 46): última cópia da coleção, só para consulta, guardada no aparelho ----------
let COPIA46=null;const CK46='copia46';
const lerCopia46=async u=>{const c=await Promise.race([IDB.get(CK46),espera(1500)]);return c&&c.u===u&&Array.isArray(c.docs)&&c.docs.length?c:null};
let ct46=null;function guardaCopia46(docs){clearTimeout(ct46);const u=uid;ct46=setTimeout(()=>{if(!started||u!==uid)return;if(!docs.size){IDB.del(CK46);return}IDB.set(CK46,{u,t:Date.now(),p:{nome:PERFIL.nome,cidade:PERFIL.cidade,plano:PERFIL.plano||'gratis',admin:!!PERFIL.admin},docs:[...docs]})},1500)}
async function limpaCopia46(){clearTimeout(ct46);await IDB.del(CK46);try{await caches.delete('fotos46')}catch(e){}}
function liga46(){try{if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{})}catch(e){}}
let fs46=false;function fotosJa46(){if(fs46||!navigator.serviceWorker||(navigator.connection&&navigator.connection.saveData))return;fs46=true;setTimeout(()=>{navigator.serviceWorker.ready.then(r=>{const L=[...FURL.values()].map(x=>x[0]);if(r.active&&L.length)r.active.postMessage({fotos:L})}).catch(()=>{})},6000)}

// ---------- telas de entrada ----------
const css=`#lg{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(120% 90% at 50% 0%,#17392c 0%,#0F2A20 55%,#0b2019 100%);color:#F7F1E6;font:15px/1.5 Figtree,system-ui,sans-serif}
#lg .bx{width:100%;max-width:380px;background:#143327;border:1px solid rgba(247,241,230,.12);border-radius:20px;padding:26px 22px;box-shadow:0 10px 40px rgba(0,0,0,.35)}
#lg h1{font:700 24px/1.15 Outfit,system-ui,sans-serif;margin:0 0 6px}#lg p{color:#C5CFC8;margin:0 0 16px}
#lg label{display:block;font-size:13px;color:#C5CFC8;margin:12px 0 5px}
#lg input{width:100%;box-sizing:border-box;padding:13px 14px;border-radius:12px;border:1px solid rgba(247,241,230,.2);background:#0F2A20;color:#F7F1E6;font-size:16px}
#lg button{width:100%;margin-top:16px;padding:13px;border:0;border-radius:12px;background:#F7F1E6;color:#0F2A20;font-weight:700;font-size:16px;cursor:pointer}
#lg button.sec{background:transparent!important;color:#F7F1E6!important;border:1px solid rgba(247,241,230,.25);font-weight:500;font-size:14px;margin-top:10px}
#lg form{display:block;margin:0;padding:0;grid-template-columns:none}#lg label,#lg input,#lg button{display:block;width:100%;max-width:none;flex:none;grid-column:auto}
#lg .lgl{font-size:12.5px;color:#C5CFC8;margin:14px 0 0;text-align:center}#lg .lgl a{color:#E3C98F}
#lg .brand{display:block;width:150px;height:auto;margin:0 auto 14px}#lg .brand+p{text-align:center}
#lg label.lgk{display:flex;gap:12px;align-items:center;min-height:48px;margin:14px 0 0;font-size:14px;line-height:1.4;cursor:pointer}#lg .lgk input{flex:none;width:24px;height:24px;margin:0;padding:0;accent-color:#6c4ce0}
#lg{overflow:auto;align-items:flex-start}#lg .bx{margin:auto;flex:none}#lg .lgk span{color:#F7F1E6}#lg .brand:has(~#lgF .lgk),#lg .brand:has(~.lgk){width:104px}
#lg button.lgg{display:flex;align-items:center;justify-content:center;gap:10px;min-height:48px;margin-top:10px;padding:0 12px;background:#fff;border:1px solid #747775;color:#1F1F1F;font:500 16px/20px "Google Sans",Roboto,Figtree,system-ui,sans-serif}#lg .lgg svg{flex:none}#lg .lgg:active{background:#eceff1}#lg .lgg:focus-visible{outline:3px solid #E3C98F;outline-offset:2px}
#lg #lgGr{margin-top:8px;min-height:0;text-align:center}#lg #lgGr:empty{display:none}
#lg p.lgo{display:flex;align-items:center;gap:12px;margin:16px 0 0;font-size:13.5px;color:#C5CFC8}#lg .lgo:before,#lg .lgo:after{content:"";flex:1;height:1px;background:rgba(247,241,230,.22)}
#lg .lgk+.er{margin-top:4px;min-height:0}#lg .lgv{display:flex;flex-wrap:wrap;gap:0 18px;justify-content:center;font-size:13.5px}#lg .lgv a{display:inline-flex;align-items:center;min-height:44px;color:inherit;text-decoration:underline;text-underline-offset:3px}
#lg .er.bom{color:#a5dcbc}#lg button:disabled{opacity:.6;cursor:default}#lg .er{color:#ffb36b;font-size:14px;margin-top:10px;min-height:1em}#lg .ok{font-size:44px;text-align:center;margin-bottom:4px}`;
function box(html){if(window.lp45)window.lp45.fecha();let o=document.getElementById('lg');if(!o){const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);o=document.createElement('div');o.id='lg';document.body.appendChild(o)}o.innerHTML='<div class="bx">'+html+'</div>';return o}
function close(){const o=document.getElementById('lg');if(o)o.remove()}
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function errPt(e){const m=(e&&(e.message||e.error_description||e))+'';
  const sec=m.match(/after (\d+) seconds?/i);if(sec)return 'Aguarde '+sec[1]+' segundos para pedir outro e-mail.';
  if(/rate limit|too many/i.test(m))return 'O limite de e-mails por hora foi atingido. Tente de novo mais tarde.';
  if(/error sending|sending .*e-?mail/i.test(m)){alog('envio',m);return 'Não conseguimos mandar o código agora. Tente de novo mais tarde ou escreva para contato@scentavie.com.'}
  if(/captcha/i.test(m))return 'Não consegui confirmar que você é uma pessoa. Recarregue a página e tente de novo.';
  if(/not authorized|authorized/i.test(m))return 'Este e-mail ainda não pode receber o acesso (cadastro em teste).';
  if(/token.*(expired|invalid)|otp.*(expired|invalid)|expired.*otp/i.test(m))return 'Código errado ou vencido. Confira ou peça outro.';
  if(/link.*(expired|invalid)|(expired|invalid).*link/i.test(m))return 'O link expirou ou já foi usado. Peça um novo.';
  if(/invalid.*email|email.*invalid/i.test(m))return 'Esse e-mail não parece certo.';
  if(/expired|invalid.*(link|token)|otp/i.test(m))return 'O link expirou ou já foi usado. Peça um novo.';
  if(/fetch|network/i.test(m))return 'Sem conexão com o servidor. Confira sua internet.';if(m==='Código errado ou vencido.')return m;alog('erro',m);return 'Não deu certo agora. Tente de novo em alguns minutos.'}
const COD='mc_cod',COD_MIN=50; // o código vale 1 hora
function guardaCod(em){try{localStorage.setItem(COD,JSON.stringify({em,t:Date.now()}))}catch(e){}}
function codAberto(){try{const j=JSON.parse(localStorage.getItem(COD)||'null');return j&&j.em&&Date.now()-j.t<COD_MIN*6e4?j.em:''}catch(e){return ''}}
const TS58='0x4AAAAAAHExZ4EKFpRoy62A';let ts58=null,tk58='',cx58=false;
function robo58(o){if(!TS58)return;tk58='';ts58=null;cx58=false;const d=document.createElement('div');d.id='lgT';d.style.marginTop='12px';o.querySelector('#lgR,#cdR').before(d);
  const liga=()=>{if(d.isConnected&&window.turnstile)ts58=window.turnstile.render(d,{sitekey:TS58,theme:'dark',appearance:'interaction-only',language:window.LANG||'en',callback:t=>{tk58=t},'before-interactive-callback':()=>{cx58=true;d.scrollIntoView({block:'nearest'})},'expired-callback':()=>{tk58=''},'error-callback':()=>{tk58=''}})};
  if(window.turnstile)return liga();const c=document.createElement('script');c.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';c.async=true;c.onload=liga;document.head.appendChild(c)}
// cada prova vale uma vez: depois de usar, pede outra. Espera 15 s; se a caixinha apareceu, espera a pessoa marcar por até 2 min
async function prova58(){if(!TS58)return undefined;for(let i=0;i<(cx58?480:60)&&!tk58;i++)await espera(250);const t=tk58;tk58='';cx58=false;try{if(ts58!=null)window.turnstile.reset(ts58)}catch(e){}return t||undefined}
// ---------- aceite dos Termos e da Privacidade ----------
// t = versão dos Termos que a pessoa precisa ter aceitado (mudar t faz o app pedir de novo a todos); p = versão da Privacidade mostrada junto.
// Sem a caixa marcada o código não é pedido. A data e a hora são do servidor (tabela aceites, função aceitar_termos).
const ACT={t:'2026-12-25',p:'2026-12-28'},AOK='mc_termos',APD='mc_aceite'; // no aparelho: conta que já aceitou; aceite marcado que ainda falta gravar
const aceiteAqui=()=>{try{return (localStorage.getItem(AOK)||'').endsWith('|'+ACT.t)}catch(e){return false}};
const marcaAceite=em=>{try{localStorage.setItem(APD,JSON.stringify({em,t:ACT.t,p:ACT.p}))}catch(e){}};
const caixaAceite=()=>`<label class="lgk"><input type="checkbox" id="lgK" aria-describedby="lgKe"><span>Li e concordo com os Termos de Uso e a Política de Privacidade.</span></label><div class="er" id="lgKe" role="alert"></div><div class="lgv"><a href="terms.html" target="_blank" rel="noopener">Termos de Uso</a><a href="privacy.html" target="_blank" rel="noopener">Política de Privacidade</a></div>`;
function ligaCaixa(o){const k=o.querySelector('#lgK'),er=o.querySelector('#lgKe');if(!k)return ()=>true;
  k.onchange=()=>{if(k.checked){er.textContent='';k.removeAttribute('aria-invalid')}};
  return ()=>{if(k.checked)return true;er.textContent='Marque a caixa para continuar.';k.setAttribute('aria-invalid','true');k.focus();return false}}
function showAceite(){return new Promise(res=>{const o=box(`<h1>Antes de continuar</h1><p>Para usar o Scentavie, confirme que você concorda com as regras do app. Leva um toque só.</p>
  <form id="acF" novalidate>${caixaAceite()}<button type="submit">Continuar</button></form><button class="sec" type="button" data-sair>Sair</button>`),ok=ligaCaixa(o);
  o.querySelector('#acF').onsubmit=e=>{e.preventDefault();if(ok())res()}})}
// Erro de rede ou do servidor nunca tranca a pessoa fora do app: fica pendente e o app tenta de novo na próxima abertura.
async function confereAceite(){const em=PERFIL.email.toLowerCase(),feito=uid+'|'+ACT.t;let pd=null;
  try{if(localStorage.getItem(AOK)===feito)return;pd=JSON.parse(localStorage.getItem(APD)||'null')}catch(e){}
  const guarda=()=>{try{localStorage.setItem(AOK,feito);localStorage.removeItem(APD)}catch(e){}};
  if(!(pd&&pd.em===em&&pd.t===ACT.t)){
    try{const {data,error}=await com(sb.from('aceites').select('termos').eq('user_id',uid).eq('termos',ACT.t).maybeSingle(),6);if(error)return;if(data){guarda();return}}catch(e){return}
    await showAceite();marcaAceite(em);pd={p:ACT.p}}
  com(sb.rpc('aceitar_termos',{p_termos:ACT.t,p_privacidade:pd.p,p_idioma:window.LANG||'en'}),15).then(({error})=>{if(error)alog('aceite',error.message);else guarda()},()=>{})}
const T3=(pt,en,es)=>({pt,es})[window.LANG]||en;
// ---------- Entrar com o Google (opcional; o código por e-mail continua) ----------
// GID = identificação pública do app no Google (não é segredo). Vazio = o botão não aparece.
// O Google devolve a pessoa direto para scentavie.com com um comprovante, que o Supabase confere. st e no provam que o pedido saiu deste aparelho.
const GID='400906671016-0ff746n0m76kdgrvktko3d63a1tpb74u.apps.googleusercontent.com',GOG='mc_gog',GMIN=20;
// o Google recusa entrar dentro do navegador de outros apps (Instagram, Facebook, TikTok): lá fica só o código
const gTem=()=>!!GID&&/^(scentavie\.com|localhost|127\.0\.0\.1)$/.test(location.hostname)&&!!(window.crypto&&crypto.subtle)&&!/FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Bytedance|Snapchat|Pinterest|Line\/|; wv\)/i.test(navigator.userAgent);
const gSorte=()=>[...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function gVai(ac){const st=gSorte(),no=gSorte(),h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(no)))].map(b=>b.toString(16).padStart(2,'0')).join('');
  localStorage.setItem(GOG,JSON.stringify({st,no,t:Date.now(),ac:!!ac}));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:GID,redirect_uri:location.origin+'/',response_type:'id_token',scope:'openid email',state:st,nonce:h,prompt:'select_account',hl:window.LANG||'en'}))}
// volta do Google: devolve a sessão, ou a frase que a tela de entrada mostra
async function gVolta(){let g=null;try{g=JSON.parse(localStorage.getItem(GOG)||'null');localStorage.removeItem(GOG)}catch(e){}
  if(!g||g.st!==back.gs||Date.now()-g.t>GMIN*6e4){alog('google','pedido que nao saiu daqui');return {msg:T3('A entrada com o Google venceu. Tente de novo.','Your Google sign-in timed out. Try again.','La entrada con Google venció. Inténtalo de nuevo.')}}
  if(!back.gt){alog('google',back.ge);return {msg:back.ge==='access_denied'?T3('Você saiu da tela do Google sem entrar. Tente de novo ou use o código por e-mail.','You left the Google screen without signing in. Try again or use the email code.','Saliste de la pantalla de Google sin entrar. Inténtalo de nuevo o usa el código por correo.'):gErro()}}
  box(`<h1>${T3('Entrando…','Signing you in…','Entrando…')}</h1><p>${T3('O Google confirmou. Só um instante.','Google confirmed. One moment.','Google confirmó. Un momento.')}</p>`);
  let data,error;try{({data,error}=await Promise.race([sb.auth.signInWithIdToken({provider:'google',token:back.gt,nonce:g.no}),espera(20000).then(()=>({error:{message:'network'}}))]))}catch(e){error=e}
  if(error||!data||!data.session){const m=(error&&error.message)||'';alog('google',m);return {msg:/fetch|network/i.test(m)?errPt('network'):gErro()}}
  const em=(data.session.user.email||'').toLowerCase();try{localStorage.setItem('mc_email',em)}catch(e){}if(g.ac)marcaAceite(em);return {s:data.session}}
const gErro=()=>T3('O Google não confirmou agora. Tente de novo ou use o código por e-mail.','Google couldn’t confirm this time. Try again or use the email code.','Google no confirmó esta vez. Inténtalo de nuevo o usa el código por correo.');
const gBotao=msg=>`<button type="button" class="lgg" id="lgG"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>${T3('Continuar com o Google','Continue with Google','Continuar con Google')}</span></button><div class="er" id="lgGr" role="alert">${esc(msg||'')}</div><p class="lgo"><span>${T3('ou com o seu e-mail','or with your email','o con tu correo')}</span></p>`;
const pedeCod=(em,prova)=>sb.auth.signInWithOtp({email:em,options:{emailRedirectTo:location.origin+location.pathname,shouldCreateUser:true,captchaToken:prova,data:{lang:window.LANG||'en'}}});
function showLogin(msg,deG){let ras='';try{ras=sessionStorage.getItem('mc_rasc')||''}catch(e){}const last=ras||localStorage.getItem('mc_email')||'',aceitou=aceiteAqui(),gg=gTem();
  const velho=(navigator.standalone||matchMedia('(display-mode: standalone)').matches)&&!/(^|\.)scentavie\.com$/.test(location.hostname)&&!/^(localhost|127\.)/.test(location.hostname);
  const o=box(`<img class="brand" src="logo-login.svg" alt="Scentavie" width="150" height="156">${velho?'<p class="er">Este ícone é do endereço antigo. Abra scentavie.com no Safari e adicione à Tela de Início de novo, para o app lembrar do seu login.</p>':''}<p>${gg?T3('Entre com o Google ou receba um código no <span style="white-space:nowrap">e-mail</span>. Sem senha.','Sign in with Google or get a code by email. No password.','Entra con Google o recibe un código en tu correo. Sin contraseña.'):'Entre com seu e-mail. Mandamos um código para você entrar, sem senha.'}</p>
  ${gg?(aceitou?'':caixaAceite())+gBotao(deG?msg:''):''}<form id="lgF"><label for="lgE">Seu e-mail</label><input id="lgE" type="email" autocomplete="email" inputmode="email" required value="${esc(last)}" placeholder="voce@exemplo.com">${aceitou||gg?'':caixaAceite()}
  <button type="submit">Enviar código de acesso</button><div class="er" id="lgR">${esc(deG&&gg?'':msg||'')}</div></form><button class="sec" id="lgC" type="button">Já tenho o código</button>${window.linha54?window.linha54():''}${aceitou?`<p class="lgl">Ao entrar, você concorda com os <a href="terms.html" target="_blank" rel="noopener">Termos de Uso</a> e a <a href="privacy.html" target="_blank" rel="noopener">Política de Privacidade</a>.</p>`:''}`),caixaOk=ligaCaixa(o);
  o.querySelector('#lgE').oninput=e=>{try{sessionStorage.setItem('mc_rasc',e.target.value.trim())}catch(x){}}; // abriu os Termos e o celular recarregou a página: o e-mail digitado volta
  o.querySelector('#lgC').onclick=()=>{const i=o.querySelector('#lgE'),em=i.value.trim().toLowerCase();if(!em||!i.checkValidity()){o.querySelector('#lgR').textContent='Digite seu e-mail primeiro.';i.focus();return}const k=o.querySelector('#lgK');if(k&&k.checked)marcaAceite(em);showCode(em)};
  if(gg){const b=o.querySelector('#lgG'),R=o.querySelector('#lgGr');
    b.onclick=async()=>{if(!caixaOk())return;R.textContent='';b.disabled=true;setTimeout(()=>{b.disabled=false},6000);try{await gVai(!aceitou)}catch(e){alog('google',e&&e.message);b.disabled=false;R.textContent=gErro()}}}
  robo58(o);
  o.querySelector('#lgF').onsubmit=async e=>{e.preventDefault();if(!caixaOk())return;const em=o.querySelector('#lgE').value.trim().toLowerCase(),b=o.querySelector('#lgF button');b.disabled=true;b.textContent='Enviando…';
    const {error}=await pedeCod(em,await prova58());
    if(error){b.disabled=false;b.textContent='Enviar código de acesso';o.querySelector('#lgR').textContent=errPt(error);return}
    if(window.medir)window.medir('codigo');localStorage.setItem('mc_email',em);guardaCod(em);if(!aceitou)marcaAceite(em);
    showCode(em)}}
function showCode(em,msg){const o=box(`<div class="ok">📬</div><h1>Confira seu e-mail</h1><p>Mandamos para <b>${esc(em)}</b> um código de 6 dígitos. Digite aqui, ou toque no link do e-mail neste mesmo aparelho. Olhe também o spam.</p>
  <form id="cdF"><label for="cdI">Código</label><input id="cdI" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" required>
  <button type="submit">Entrar</button><div class="er" id="cdR">${esc(msg||'')}</div></form><button class="sec" id="cdN" type="button"></button><button class="sec" id="lgB" type="button">${T3('Usar outro e-mail','Use another email','Usar otro correo')}</button>
  <p class="lgl">${T3('Não chegou? Escreva para','Didn’t get it? Write to','¿No llegó? Escribe a')} <a href="mailto:contato@scentavie.com?subject=${encodeURIComponent(T3('Não recebi o código','I did not get my code','No recibí el código'))}">contato@scentavie.com</a></p>`);
  // pedir outro código sem sair daqui; o servidor só aceita um pedido por minuto
  const nv=o.querySelector('#cdN'),rN=o.querySelector('#cdR'),diz=(t,bom)=>{rN.classList.toggle('bom',!!bom);rN.textContent=t};let rodando=false;
  const conta=()=>{if(!nv.isConnected||rodando)return;let t=0;try{const j=JSON.parse(localStorage.getItem(COD)||'null');if(j&&j.em===em)t=j.t}catch(e){}
    const f=Math.min(60,Math.ceil((t+6e4-Date.now())/1000));nv.disabled=f>0;nv.textContent=T3('Enviar outro código','Send another code','Enviar otro código')+(f>0?` (${f} s)`:'');if(f>0)setTimeout(conta,1000)};conta();
  nv.onclick=async()=>{let pd=null;try{pd=JSON.parse(localStorage.getItem(APD)||'null')}catch(e){}
    if(!aceiteAqui()&&!(pd&&pd.em===em&&pd.t===ACT.t)){showLogin(T3('Marque a caixa dos Termos e peça o código.','Tick the Terms box and ask for the code.','Marca la casilla de los Términos y pide el código.'));return}
    rodando=true;nv.disabled=true;nv.textContent=T3('Enviando…','Sending…','Enviando…');diz('');if(!o.querySelector('#lgT'))robo58(o);
    let error;try{({error}=await pedeCod(em,await prova58()))}catch(e){error=e}rodando=false;if(!nv.isConnected)return;
    if(!error){guardaCod(em);diz(T3('Mandamos outro código. Use o mais novo.','We sent another code. Use the newest one.','Enviamos otro código. Usa el más nuevo.'),1)}else diz(errPt(error));conta()};
  o.querySelector('#lgB').onclick=()=>{try{localStorage.removeItem(COD)}catch(e){}showLogin()};
  o.querySelector('#cdF').onsubmit=async e=>{e.preventDefault();const t=o.querySelector('#cdI').value.replace(/\D/g,''),b=o.querySelector('#cdF button');b.disabled=true;b.textContent='Entrando…';
    const {data,error}=await sb.auth.verifyOtp({email:em,token:t,type:'email'});
    if(error||!data.session){b.disabled=false;b.textContent='Entrar';diz(errPt(error||'Código errado ou vencido.'));return}
    entrou(data.session)}}
function showPerfil(){return new Promise(res=>{const o=box(`<h1>Bem-vindo! 👋</h1><p>Se quiser, personalize o app. Nada aqui é obrigatório.</p>
  <form id="pfF"><label for="pfN">Como você quer ser chamado?</label><input id="pfN" maxlength="40" autocomplete="given-name" value="${esc(PERFIL.nome)}">
  <label for="pfC">Onde você está? É para a sugestão do dia combinar com o clima.</label>${window.pedirLocal22&&navigator.geolocation?'<button class="sec" id="pfG" type="button" style="margin-top:2px">📍 Usar minha localização</button>':''}<input id="pfC" maxlength="60" autocomplete="address-level2" value="${esc(PERFIL.cidade)}" placeholder="Ou digite a cidade" style="margin-top:10px">
  <button type="submit">Começar</button><button class="sec" id="pfP" type="button">Pular</button><div class="er" id="pfR"></div></form>`);
  const gb=o.querySelector('#pfG');if(gb)gb.onclick=async()=>{const R=o.querySelector('#pfR');R.textContent='';gb.disabled=true;gb.textContent='Procurando…';try{await window.pedirLocal22();gb.textContent='✓ Localização pronta'}catch(e){gb.textContent='📍 Usar minha localização';gb.disabled=false;R.textContent=e.message}};
  o.querySelector('#pfF').onsubmit=async e=>{e.preventDefault();const nome=o.querySelector('#pfN').value.trim(),cidade=o.querySelector('#pfC').value.trim();
    const {error}=await sb.from('profiles').upsert({id:uid,nome,cidade});if(error){o.querySelector('#pfR').textContent=errPt(error);return}
    PERFIL.nome=nome;PERFIL.cidade=cidade;res()};
  // Pular: entra na hora; o perfil em branco fica gravado e a pergunta não volta (se a gravação falhar, pergunta na próxima entrada)
  o.querySelector('#pfP').onclick=()=>{sb.from('profiles').upsert({id:uid,nome:'',cidade:''}).then(({error})=>{if(error)console.warn(error)},()=>{});res()}})}

async function lePerfil(){const r=await ler1(()=>sb.from('profiles').select('nome,cidade').eq('id',uid).maybeSingle());if(r.ok&&r.data){PERFIL.nome=r.data.nome||'';PERFIL.cidade=r.data.cidade||''}return r}
async function lePlano(){const r=await ler1(()=>sb.from('planos').select('*').eq('user_id',uid).maybeSingle()),pl=r.data;PERFIL.planoErro=!r.ok;if(!r.ok){PERFIL.plano=PERFIL.plano||'gratis';return r}
  PERFIL.plano='gratis';PERFIL.admin=false;PERFIL.ate=null;PERFIL.cancela=false;PERFIL.anual=false;PERFIL.assina=false;PERFIL.avulso=false;PERFIL.pagoAte=null;PERFIL.cliente=!!(pl&&pl.stripe_customer);
  if(pl){PERFIL.admin=!!pl.admin;PERFIL.ate=pl.ate||null;const nv='pago_plano' in pl,pa=nv?pl.pago_ate:(pl.stripe_sub?pl.ate:null);PERFIL.assina=!!((nv?/^(plus|pro)$/.test(pl.pago_plano||''):pl.stripe_sub&&pl.plano!=='gratis')&&(!pa||new Date(pa)>new Date()));PERFIL.pagoAte=PERFIL.assina?pa:null;PERFIL.avulso=PERFIL.assina&&nv&&!pl.stripe_sub; // 1 ano pago de uma vez: acaba sozinho, não há assinatura para cancelar
   PERFIL.cancela=PERFIL.assina&&!!pl.cancela;PERFIL.anual=!!(PERFIL.assina&&pa&&new Date(pa)-Date.now()>45*864e5);PERFIL.plano=pl.ate&&new Date(pl.ate)<new Date()?'gratis':(pl.plano||'gratis')}return r}
window.relePlano=async()=>{if(!uid)return false;const r=await lePlano();dispatchEvent(new Event('perfil33'));return r.ok};
let LENTA60=false; // a rede já mostrou que está ruim: abre a cópia do aparelho sem esperar de novo
async function entrou(session,cp){if(started)return;started=true;if(window.lp45)window.lp45.fecha();uid=session.user.id;PERFIL.email=session.user.email||'';COPIA46=cp=cp||await lerCopia46(uid);liga46();
  try{const lg=window.LANG||'en';if((session.user.user_metadata||{}).lang!==lg)sb.auth.updateUser({data:{lang:lg}}).catch(()=>{})}catch(e){}
  try{localStorage.removeItem(COD)}catch(e){}
  const le46=Promise.all([lePerfil(),lePlano()]),r46=await (cp?Promise.race([le46,espera(navigator.onLine&&session.access_token?3500:300)]):le46); // com cópia no aparelho, não espera a rede ruim
  LENTA60=!!cp&&!(r46&&r46[0].ok);
  if(cp&&!(r46&&r46[0].ok&&r46[1].ok)){if(!PERFIL.nome){PERFIL.nome=cp.p.nome||'';PERFIL.cidade=cp.p.cidade||''}if(!(r46&&r46[1].ok)){PERFIL.plano=cp.p.plano||'gratis';PERFIL.admin=!!cp.p.admin}if(!r46)le46.then(()=>dispatchEvent(new Event('perfil33')))}
  const [pf,pl]=r46||[{ok:false},{ok:false}];try{sessionStorage.removeItem('mc_rasc')}catch(e){}
  if(pf.ok&&session.access_token)await confereAceite();
  if(pf.ok&&!pf.data)await showPerfil(); // só pergunta uma vez: quando a leitura deu certo e o perfil ainda não existe
  if(!pf.ok||!pl.ok)(async()=>{let a=pf.ok,b=pl.ok;while(!a||!b){await espera(20000);if(!a)a=(await lePerfil()).ok;if(!b)b=(await lePlano()).ok;dispatchEvent(new Event('perfil33'))}})();
  close();readyRes(uid);if(session.access_token){visto(session.user);presenca45(session.user)}}
// último acesso (user_metadata.visto, 1x/dia): o radar pausa o plano Grátis após 15 dias sem abrir o app; abrir reativa
function visto(u){try{const md=u.user_metadata||{},hoje=new Date().toISOString().slice(0,10),ant=md.visto||'';if(ant===hoje)return;
  sb.auth.updateUser({data:{visto:hoje}}).catch(()=>{});
  const pago=PERFIL.planoErro||PERFIL.admin||PERFIL.plano!=='gratis';
  if(!pago&&ant&&(Date.parse(hoje)-Date.parse(ant))>15*864e5){const L=window.LANG||'en';
    const m={pt:'Seu radar estava pausado por falta de uso e voltou a funcionar.',es:'Tu radar estaba en pausa por falta de uso y volvió a funcionar.',en:'Your radar was paused for inactivity and is running again.'}[L]||'';
    setTimeout(()=>{try{window.toast&&window.toast(m)}catch(e){}},1500);
    if(window.radarAgora)window.radarAgora().catch(()=>{})}}catch(e){}}
// medição própria: 1 vez por dia, marca que esta conta abriu o app. Conta criada antes da mudança na privacidade vê o aviso primeiro e só conta na próxima vez que abrir.
function presenca45(u){try{if(PERFIL.admin)return;if(window.medir)window.medir('entrou');
  if(Date.parse(u.created_at||0)<Date.parse('2026-12-27T05:00:00Z')&&localStorage.getItem('mc_priv45')!==uid){if(window.aviso45)window.aviso45(()=>{try{localStorage.setItem('mc_priv45',uid)}catch(e){}});return}
  const k=uid+new Date().toISOString().slice(0,10);if(localStorage.getItem('mc_pres')===k)return;sb.rpc('presenca').then(({error})=>{if(!error)try{localStorage.setItem('mc_pres',k)}catch(e){}},()=>{})}catch(e){}}
window.adminMedida=async d=>{const {data,error}=await sb.rpc('admin_medida',{p_dias:d});if(error)throw error;return data};
window.adminUsuarios=async()=>{const {data,error}=await sb.rpc('admin_usuarios');if(error)throw error;return data||[]};
window.adminDarPlano=async(alvo,novo,dias)=>{const {error}=await sb.rpc('admin_dar_plano',{alvo,novo,dias:dias==null?null:dias});if(error)throw error};
window.excluirConta=async()=>{const r=await fetch(SB_URL+'/functions/v1/stripe',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({acao:'excluir_conta',confirmar:'EXCLUIR'})});
  const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw new Error(j.erro||('erro '+r.status));
  try{await limpaCopia46()}catch(e){}try{await sb.auth.signOut({scope:'local'})}catch(e){}try{Object.keys(localStorage).filter(k=>/^(mc_|sb-)/.test(k)).forEach(k=>localStorage.removeItem(k))}catch(e){}try{indexedDB.deleteDatabase('scentavie')}catch(e){}return true};
// sai deste aparelho mesmo sem internet; os outros aparelhos continuam conectados
window.sairConta=async()=>{try{if(localStorage.getItem('mc_email'))localStorage.setItem('mc_guia','1');clearTimeout(ftm);['mc_email',APD,FKEY,'mc_loc','mc_wx','mc_geo','mc_err','mc_sug47','mc_passeio','mc_pres','mc_authlog','mc_dfoto',COD,GOG].forEach(k=>localStorage.removeItem(k))}catch(e){}
  try{await limpaCopia46()}catch(e){}try{await Promise.race([sb.auth.signOut({scope:'local'}),espera(4000)])}catch(e){}try{await STORE.removeItem(SKEY)}catch(e){}location.replace(location.pathname)};
window.sairTodos58=async()=>{const {error}=await com58(sb.auth.signOut({scope:'global'}));if(error)throw error;await window.sairConta()};
const com58=p=>Promise.race([p,espera(10000).then(()=>({error:new Error('demorou')}))]);
window.salvarPerfil=async(nome,cidade)=>{const {error}=await sb.from('profiles').upsert({id:uid,nome,cidade});if(error)throw error;PERFIL.nome=nome;PERFIL.cidade=cidade};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-sair]');if(b){e.preventDefault();window.sairConta()}});

// link de entrada: abre direto só se for do e-mail que pediu o código aqui ou da conta que já está aberta; senão pergunta antes
async function contaDoLink(){let em='',dono='';try{em=String(JSON.parse(decodeURIComponent(escape(atob(back.at.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))))).email||'').toLowerCase()}catch(e){}
  try{dono=String(JSON.parse(await STORE.getItem(SKEY)||'null')?.user?.email||'').toLowerCase()}catch(e){}
  return (em&&(em===codAberto()||em===dono))||perguntaConta(em)}
function perguntaConta(em){return new Promise(res=>{const o=box(`<h1>Entrar nesta conta?</h1><p><b>${esc(em)}</b></p><p>O link abre essa conta neste aparelho. Se não foi você que pediu para entrar, toque em Cancelar.</p><button type="button" id="lkS">Entrar</button><button class="sec" type="button" id="lkN">Cancelar</button>`);
  const f=v=>{o.remove();res(v)};o.querySelector('#lkS').onclick=()=>f(true);o.querySelector('#lkN').onclick=()=>f(false)})}
async function boot(){
  if(back.at&&back.rt&&await contaDoLink()){const {data,error}=await sb.auth.setSession({access_token:back.at,refresh_token:back.rt});if(error){showLogin(errPt(error));return}return entrou(data.session)}
  let gmsg='';if(back.gs){const g=await gVolta();if(g.s)return entrou(g.s);gmsg=g.msg}
  let session=null,us46=null,cp46=null;try{us46=JSON.parse(await STORE.getItem(SKEY)||'null')?.user;if(us46&&us46.id)cp46=await lerCopia46(us46.id)}catch(e){}
  const sem46=()=>entrou({user:us46},cp46);if(cp46&&!navigator.onLine)return sem46();
  try{({data:{session}}=await (cp46?Promise.race([sb.auth.getSession(),espera(4000).then(()=>({data:{session:null}}))]):sb.auth.getSession()))}catch(e){alog('getSession',e&&e.message)}
  if(!session){ // tem sessão guardada mas a renovação falhou (ex.: celular abrindo sem internet): tenta de novo antes de pedir o e-mail
    let rt=null;try{rt=JSON.parse(await STORE.getItem(SKEY)||'null')?.refresh_token}catch(e){}
    for(let i=0;rt&&!session&&i<4;i++){
      if(!navigator.onLine)await new Promise(r=>{addEventListener('online',r,{once:true});setTimeout(r,8000)});
      const {data,error}=await (cp46?Promise.race([sb.auth.refreshSession({refresh_token:rt}),espera(3000).then(()=>({error:{message:'demorou'}}))]):sb.auth.refreshSession({refresh_token:rt}));session=data&&data.session;
      if(!session){alog('refresh',error&&error.message);if(error&&/invalid|not found|already used|revoked|expired/i.test(error.message||''))break;if(cp46)return sem46();await new Promise(r=>setTimeout(r,1500*(i+1)))}}}
  if(session)return entrou(session);
  if(gmsg){showLogin(gmsg,1);return}
  if(back.err){showLogin(errPt(back.err));return}
  {const em=codAberto();if(em){showCode(em);return}} // voltou do e-mail e o app recarregou: abre direto onde digita o código
  try{if(window.lp45)await window.lp45.espera()}catch(e){} // página de entrada: segue quando tocar em Começar ou Entrar
  try{if(window.guiaAntes)await window.guiaAntes()}catch(e){} // cliente novo no celular: ensina a pôr o ícone antes do login (no iPhone o login do Safari não passa para o ícone)
  showLogin()}
sb.auth.onAuthStateChange((ev,s)=>{if(ev!=='TOKEN_REFRESHED'&&ev!=='INITIAL_SESSION')alog(ev,s?'com sessão':'sem sessão');if(ev==='SIGNED_OUT'&&started)limpaCopia46().finally(()=>location.replace(location.pathname))});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();

// ---------- fotos ----------
const DAY=86400,FDIAS=7;
async function signIds(ids){lerLinks();if(fprova)await fprova;ids=[...new Set(ids.filter(i=>i&&!BLOB.has(i)))];for(let i=0;i<ids.length;i+=100){const part=ids.slice(i,i+100);
  const {data,error}=await Promise.race([sb.storage.from('fotos').createSignedUrls(part.map(x=>uid+'/'+x),FDIAS*DAY),espera(15000).then(()=>({error:'demorou'}))]).catch(error=>({error}));if(error){console.warn(error);continue}
  (data||[]).forEach((r,j)=>{if(r&&r.signedUrl){BLOB.set(part[j],r.signedUrl);FURL.set(part[j],[r.signedUrl,Date.now()+FDIAS*DAY*1000])}});guardaLinks()}}
// foto guardada que não abriu (link vencido ou recusado): pede outro link, uma vez por foto
const FTENT=new Set();
document.addEventListener('error',e=>{const im=e.target;if(!im||im.tagName!=='IMG'||!navigator.onLine)return;const u=im.currentSrc||im.src;
  for(const [k,[url]] of FURL)if(url===u){if(FTENT.has(k))return;FTENT.add(k);FURL.delete(k);BLOB.delete(k);guardaLinks();signIds([k]).then(()=>{const n=BLOB.get(k);if(n&&n!==u&&im.src===u)im.src=n});return}},true);
const fotoIds=list=>list.flatMap(d=>d?[d.fotoAsset,d.foto2Asset]:[]);
const assets={async upload(blob){const ext=/png/.test(blob.type)?'png':/webp/.test(blob.type)?'webp':'jpg';const name=crypto.randomUUID()+'.'+ext;
  const {error}=await sb.storage.from('fotos').upload(uid+'/'+name,blob,{contentType:blob.type||'image/jpeg',cacheControl:'31536000',upsert:false});if(error)throw new Error(errPt(error));
  await signIds([name]);return {id:name}}};

// ---------- banco (mesma forma do db do Claude) ----------
// Junta duas versões da mesma ficha (outro aparelho ou o radar salvou no meio): cada lado leva só o que mudou desde "base".
const vazio=v=>v==null||v==='',obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const cj=v=>vazio(v)?'null':Array.isArray(v)?'['+v.map(cj).join()+']':obj(v)?'{'+Object.keys(v).filter(k=>!vazio(v[k])).sort().map(k=>JSON.stringify(k)+':'+cj(v[k])).join()+'}':JSON.stringify(v);
const igual=(a,b)=>cj(a)===cj(b);
function junta(base,meu,deles){const o={};base=base||{};
  for(const k of new Set([...Object.keys(deles),...Object.keys(meu)])){const b=base[k],m=meu[k],d=deles[k];let v;
    if(k==='usos'&&(Array.isArray(m)||Array.isArray(d))){const B=new Set(b||[]),M=new Set(m||[]),S=new Set(d||[]);for(const x of M)if(!B.has(x))S.add(x);for(const x of B)if(!M.has(x))S.delete(x);v=[...S].sort().reverse()}
    else if(igual(m,b))v=d;else if(igual(d,b))v=m;
    else if(/^(links|hist|outras|alertas)$/.test(k)&&Array.isArray(m)&&m.length&&Array.isArray(d))v=d; // quem escreve estas listas é o radar; o app só as zera (troca de tamanho)
    else if(obj(m)&&obj(d))v=junta(obj(b)?b:{},m,d);
    else v=m; // os dois mudaram o mesmo campo: vale quem salvou por último
    if(v!==undefined)o[k]=v}
  return o}
function makeCol(){const docs=new Map(),ver=new Map(),bas=new Map(),ger=new Map(),fila=new Map(),subs=[];let first=true,busy=null,falhas=0,tm=null,mostrada=null;const prov=new Set();
  // docs = o que o app vê; bas = cópia (texto) do que está no servidor; ver = versão dessa cópia
  const emit=(ch,copia)=>{if(!copia){guardaCopia46(docs);fotosJa46()}const s={empty:docs.size===0&&!copia,size:docs.size,metadata:{fromCache:!!copia,hasPendingWrites:false},docChanges:()=>ch.map(c=>({type:c.type,doc:{id:c.id,exists:c.type!=='removed',data:()=>c.data}}))};subs.forEach(([f])=>{try{f(s)}catch(e){console.error(e)}})};
  function mostraCopia(){const c=COPIA46;if(!first||mostrada||!c||!subs.length)return;mostrada=new Set(c.docs.map(x=>x[0]));lerLinks();
    for(const k of fotoIds(c.docs.map(x=>x[1])))if(k&&!BLOB.has(k)){prov.add(k);BLOB.set(k,SB_URL+'/storage/v1/object/sign/fotos/'+uid+'/'+k+'?token=copia')} // o sw.js acha a foto pelo nome
    emit(c.docs.map(([id,data])=>({type:'added',id,data})),true)}
  const soLer=()=>{if(mostrada)throw {code:'offline',message:'sem internet'}};
  async function pages(cols){const out=[];for(let f=0;;f+=1000){const {data,error}=await com(sb.from('docs').select(cols).order('id').range(f,f+999),45);if(error)throw error;out.push(...data);if(data.length<1000)break}return out}
  async function fetchAll(){ // devolve id → linha nova, ou null quando não mudou
    const out=new Map();if(first||!docs.size){(await pages('id,data,atualizado')).forEach(r=>out.set(r.id,r));return out}
    const L=await pages('id,atualizado'),muda=L.filter(r=>!docs.has(r.id)||ver.get(r.id)!==r.atualizado).map(r=>r.id);
    L.forEach(r=>out.set(r.id,null));
    for(let i=0;i<muda.length;i+=100){const {data,error}=await com(sb.from('docs').select('id,data,atualizado').in('id',muda.slice(i,i+100)),45);if(error)throw error;data.forEach(r=>out.set(r.id,r))}
    return out}
  async function sync(){if(busy)return busy;clearTimeout(tm);busy=(async()=>{try{const g0=new Map(ger),all=await fetchAll();for(const k of prov)BLOB.delete(k);prov.clear();await signIds(fotoIds([...all.values()].map(r=>r&&r.data)));const ch=[];
    const mexeu=id=>fila.has(id)||ger.get(id)!==g0.get(id); // salvo neste aparelho durante a leitura: o que chegou já é velho
    all.forEach((r,id)=>{if(!r||mexeu(id))return;const o=bas.has(id)?JSON.parse(bas.get(id)):null;docs.set(id,r.data);bas.set(id,JSON.stringify(r.data));ver.set(id,r.atualizado);if(!o)ch.push({type:'added',id,data:r.data});else if(!igual(o,r.data))ch.push({type:'modified',id,data:r.data})});
    [...docs.keys()].forEach(id=>{if(!all.has(id)&&!mexeu(id)){docs.delete(id);bas.delete(id);ver.delete(id);ch.push({type:'removed',id})}});
    if(mostrada){for(const id of mostrada)if(!all.has(id))ch.push({type:'removed',id});mostrada=null}COPIA46=null;const era=first||falhas;first=false;falhas=0;if(ch.length||era)emit(ch)}
    catch(e){falhas++;mostraCopia();if(!mostrada)subs.forEach(([,er])=>er&&er({code:e.code||e.message||'erro'}));tm=setTimeout(()=>{if(document.visibilityState==='visible')sync()},Math.min(60,5*2**falhas)*1000)}finally{busy=null}})();return busy}
  const volta=()=>{if(document.visibilityState==='visible'&&subs.length)sync()};
  document.addEventListener('visibilitychange',volta);addEventListener('online',volta);
  setInterval(volta,5*60*1000);
  const grava=(id,data,at)=>{docs.set(id,data);bas.set(id,JSON.stringify(data));ver.set(id,at);ger.set(id,(ger.get(id)||0)+1)};
  async function put1(id,meu,b0){const sig=corta(22),ja=bas.get(id);const erro=e=>{throw e};
    const le=async()=>{const {data,error}=await com(sb.from('docs').select('data,atualizado').eq('id',id),sig);if(error)erro(error);return data&&data[0]};
    let m=meu,b=ja?JSON.parse(ja):null,v=ver.get(id);
    if(b&&b0&&b0!==ja)m=junta(JSON.parse(b0),m,b); // outra gravação daqui terminou antes desta
    for(let i=0;i<6;i++){
      if(b&&v){const {data,error}=await com(sb.from('docs').update({data:m}).eq('id',id).eq('atualizado',v).select('atualizado'),sig);if(error)erro(error);
        if(data&&data.length)return fim(m,data[0].atualizado);
        const c=await le();if(!c){b=null;v=null;continue} // apagada no outro aparelho: grava de novo, não perde o que foi escrito aqui
        m=junta(b,m,c.data);b=c.data;v=c.atualizado}
      else{const {data,error}=await com(sb.from('docs').insert({user_id:uid,id,data:m}).select('atualizado'),sig);
        if(!error)return fim(m,data&&data[0]?data[0].atualizado:null);
        if(error.code!=='23505')erro(error);
        const c=await le();if(!c)continue;
        const sem=x=>({...x,atualizado:null,criado:null});
        if(igual(sem(m),sem(c.data)))return fim(c.data,c.atualizado); // era a nossa gravação anterior, que chegou sem resposta
        if(m.tipo!=='desejo'){const nova=!docs.has(id);grava(id,c.data,c.atualizado);await signIds(fotoIds([c.data]));emit([{type:nova?'added':'modified',id,data:c.data}]);erro({code:'exists',message:'Este perfume já está na sua coleção.'})}
        m=junta({},m,c.data);b=c.data;v=c.atualizado}}
    erro({code:'conflito',message:'conflito'});
    async function fim(d,at){const had=docs.has(id);grava(id,d,at);await signIds(fotoIds([d]));emit([{type:had?'modified':'added',id,data:d}])}}
  function put(id,data){try{soLer()}catch(e){return Promise.reject(e)}const b0=bas.get(id),ant=fila.get(id)||Promise.resolve();const p=ant.catch(()=>{}).then(()=>put1(id,data,b0));fila.set(id,p);const sai=()=>{if(fila.get(id)===p)fila.delete(id)};p.then(sai,sai);return p}
  return {_sync:sync,onSnapshot(fn,er){subs.push([fn,er]);if(COPIA46)setTimeout(mostraCopia,navigator.onLine&&!LENTA60?5000:0);sync();return()=>{const i=subs.findIndex(x=>x[0]===fn);if(i>=0)subs.splice(i,1)}},
    doc(id){id=String(id);return {id,
      base:()=>bas.has(id)?JSON.parse(bas.get(id)):null,
      set:d=>put(id,JSON.parse(JSON.stringify(d))),
      async update(p){const o=docs.get(id);if(!o)throw {code:'not-found'};return put(id,Object.assign({},o,JSON.parse(JSON.stringify(p))))},
      async get(){const o=docs.get(id);return {id,exists:!!o,data:()=>o}},
      async delete(){soLer();const {error}=await com(sb.from('docs').delete().eq('id',id),22);if(error)throw error;ger.set(id,(ger.get(id)||0)+1);bas.delete(id);ver.delete(id);if(docs.delete(id))emit([{type:'removed',id}])}}}}}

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
window.assinar=async(acao,plano,ciclo,aceite)=>{if(acao==='checkout'&&window.medir)window.medir('pagar');const r=await fetch(SB_URL+'/functions/v1/stripe',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({acao,plano,ciclo,aceite})});const j=await r.json().catch(()=>({}));if(!r.ok||!j.url)throw new Error(j.erro||('HTTP '+r.status));location.href=j.url};
window.radarAgora=async id=>{const r=await fetch(SB_URL+'/functions/v1/radar',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify(typeof id==='string'?{id}:{})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erro||('erro '+r.status));if(COL&&COL._sync)await COL._sync();return j};
// conferir a lista inteira uma vez por conta (28/12): um desejo por pedido; quem conta e recusa a segunda vez é o servidor
window.radarLista=async id=>{const r=await fetch(SB_URL+'/functions/v1/radar',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+await tok()},body:JSON.stringify({lista:id})});
  const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.erro||('erro '+r.status));e.code=j.codigo||'';throw e}const x=(j.perfumes||[])[0];if(!x||x.id!==id||!('preco' in x))throw new Error('radar');return x};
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
