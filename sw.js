// Scentavie, uso sem internet (Pacote 46). Regra: com internet, a página SEMPRE vem da rede; a cópia só aparece quando a rede não responde.
// Para desligar de vez: publicar sw_desliga.js no lugar deste arquivo.
const APP='app91',FOTOS='fotos46',MAXF=800,RAIZ=new URL('./',self.location).href;
const FIXOS=['supabase.js','logo-login.svg','favicon.svg','icon-180.png','icon-192.png','manifest.webmanifest','herbario.css','noite.css','bv/grand-soir.webp','fonts/libre-caslon-text-latin-400-normal.woff2','fonts/instrument-sans-latin-wght-normal.woff2','fonts/familjen.woff2','fonts/karla.woff2','fonts/lora.woff2','fonts/lorai.woff2','fonts/plexmono-400.woff2','fonts/plexmono-500.woff2'];
const tipoOk=(u,r)=>{const t=r.headers.get('content-type')||'';return r.ok&&!r.redirected&&!(/\.(js|svg|png|webp|webmanifest|css|woff2)$/.test(new URL(u).pathname)&&/html/.test(t))}; // o servidor devolve o app no lugar de arquivo que falta
// guarda a página só depois de guardar o supa.js que ela pede: nunca mistura duas versões
async function guarda(r){const h=await r.clone().text();if(!r.ok||!h.includes('id="rol"'))return;const m=h.match(/supa\.js\?v=[0-9a-f]+/),e=h.match(/herbario\.css\?v=\d+/),f=h.match(/noite\.css\?v=\d+/);if(!m)return;const c=await caches.open(APP),u=new URL(m[0],RAIZ).href,U=[u,...(e?[new URL(e[0],RAIZ).href]:[]),...(f?[new URL(f[0],RAIZ).href]:[])];
  for(const x of U)if(!await c.match(x)){const s=await fetch(x);if(!tipoOk(x,s))return;await c.put(x,s)}
  await c.put(RAIZ,new Response(h,{headers:{'content-type':'text/html; charset=utf-8'}}));
  for(const k of await c.keys())if(/supa\.js|(?:herbario|noite)\.css\?v=/.test(k.url)&&!U.includes(k.url))await c.delete(k)}
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(APP);await guarda(await fetch(RAIZ,{cache:'no-cache'}));
  await Promise.all(FIXOS.map(async f=>{try{const u=new URL(f,RAIZ).href,r=await fetch(u);if(tipoOk(u,r))await c.put(u,r)}catch(x){}}));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==APP&&k!==FOTOS)await caches.delete(k);await self.clients.claim()})()));
async function pagina(e){const rede=fetch(e.request);e.waitUntil(rede.then(r=>r.type==='basic'?guarda(r.clone()):0).catch(()=>{}));
  let t;try{const r=await Promise.race([rede,new Promise((_,no)=>{t=setTimeout(()=>no(new Error('lenta')),6000)})]);clearTimeout(t);if(r.status<500)return r;throw new Error('servidor')}
  catch(x){clearTimeout(t);return await (await caches.open(APP)).match(RAIZ)||rede}}
async function fixo(req,u){const c=await caches.open(APP),v=u.search.startsWith('?v=');if(v){const m=await c.match(u.href);if(m)return m}
  const g=v?null:await c.match(u.href);
  try{const r=await Promise.race([fetch(req),...(g?[new Promise((_,no)=>setTimeout(()=>no(new Error('lenta')),2500))]:[])]);if(!v&&tipoOk(u.href,r))await c.put(u.href,r.clone());return r}catch(x){const m=await c.match(u.href,{ignoreSearch:u.pathname.endsWith('.css')});if(m)return m;throw x}}
// foto da coleção: o nome do arquivo nunca muda de conteúdo, então a cópia do aparelho vale (e poupa internet)
const chaveF=u=>u.origin+u.pathname;let poda=0;
async function foto(req,u){const c=await caches.open(FOTOS),m=await c.match(chaveF(u));if(m)return m;
  let r;try{r=await fetch(u.href,{mode:'cors',credentials:'omit'})}catch(x){return fetch(req)}
  if(r.ok&&/^image\//.test(r.headers.get('content-type')||'')){await c.put(chaveF(u),r.clone()).catch(()=>{});if(++poda%25===0){const L=await c.keys();for(const k of L.slice(0,Math.max(0,L.length-MAXF)))await c.delete(k)}}
  return r}
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;const u=new URL(q.url);
  if(u.pathname.startsWith('/storage/v1/object/sign/fotos/')&&/\.supabase\.co$/.test(u.hostname)){e.respondWith(foto(q,u));return}
  if(u.origin!==self.location.origin)return;
  if(q.mode==='navigate'){if(u.pathname===new URL(RAIZ).pathname||u.pathname===new URL('index.html',RAIZ).pathname)e.respondWith(pagina(e));return}
  const f=u.href.slice(RAIZ.length).split('?')[0];if(FIXOS.includes(f)||f==='supa.js')e.respondWith(fixo(q,u))});
self.addEventListener('message',e=>{const d=e.data||{};
  if(d.fotos)e.waitUntil((async()=>{const L=d.fotos.slice(0,MAXF),um=async()=>{while(L.length){const h=L.shift();try{await foto(new Request(h,{mode:'no-cors'}),new URL(h))}catch(x){}}};await Promise.all([um(),um(),um()])})());
  if(d.sair)e.waitUntil(caches.delete(FOTOS))});
