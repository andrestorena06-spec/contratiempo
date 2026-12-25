// Contratiempo: juego por equipos en dos celulares.
// El estado de la partida (S) viaja completo en cada cambio; gana la revisión (rev) más alta.
{
const BROKERS=window.BROKERS||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const RAIZ='contratiempo/v1/', KEY='contratiempo1', ABC='ABCDEFGHJKLMNPQRSTUVWXYZ';
const $=s=>document.querySelector(s), app=$('#app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const azar=a=>a[Math.floor(Math.random()*a.length)];
const mezclar=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const COL=['#35c2f0','#ff86ab'], FONDO='#17171c';
// L: datos de este celular. S: partida compartida.
let L={v:'menu',id:Math.random().toString(36).slice(2,10),mi:null,cod:'',nombre:'',seg:30,meta:40}, S=null;
let cli=null, red='sin conexión', desfase=0, err='', tick=null, lock=null, ac=null, espera=null;
try{const g=JSON.parse(localStorage.getItem(KEY)||'{}');L={...L,...g.L};S=g.S||null}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({L,S}))}catch(e){}};
const local=()=>!L.cod, puedo=()=>local()||L.mi===S.turno;

// ---------- red ----------
function publicar(){if(cli&&!local())cli.publish(RAIZ+L.cod,JSON.stringify({...S,ahora:Date.now()}),{qos:1,retain:true})}
function cambio(){S.rev++;save();publicar();pintar()}
function recibir(txt,retenido){
  let m;try{m=JSON.parse(txt)}catch(e){return}
  if(!m||typeof m.rev!=='number'||!Array.isArray(m.eq))return;
  if(L.v==='entrando'){
    clearTimeout(espera);
    const ya=m.disp.indexOf(L.id);
    if(ya<0&&m.disp[1])return salir('Esa sala ya tiene dos celulares.');
    S=m;L.v='juego';
    if(ya<0){L.mi=1;S.disp[1]=L.id;S.eq[1]=L.nombre;return cambio()}
    L.mi=ya;save();return pintar();
  }
  if(!S)return;
  if(m.rev<S.rev){if(retenido)publicar();return}
  if(m.rev===S.rev)return;
  if(!retenido)desfase=Date.now()-m.ahora;
  S=m;save();pintar();
}
function conectar(){
  if(local()||!window.mqtt)return;
  const cod=L.cod;cli?.end(true);
  const c=cli=mqtt.connect(BROKERS[+cod[0]-1],{clientId:'contra_'+L.id+'_'+Math.random().toString(36).slice(2,7),reconnectPeriod:2000,connectTimeout:8000,keepalive:20});
  const est=t=>{if(c!==cli)return;red=t;const n=$('#red');if(n)n.textContent=t};
  c.on('connect',()=>{est('conectado');c.subscribe(RAIZ+cod,{qos:1},()=>{if(c===cli&&S&&L.v==='juego')publicar()})});
  c.on('message',(t,p,k)=>{if(c===cli)recibir(p.toString(),k.retain)});
  c.on('close',()=>est('reconectando'));c.on('error',()=>{});
}
// Busca el primer servidor que responda; su número es el primer dígito del código.
function probar(i){return new Promise((si,no)=>{
  if(i>=BROKERS.length||!window.mqtt)return no();
  const c=mqtt.connect(BROKERS[i],{reconnectPeriod:0,connectTimeout:6000});let f=false;
  const fin=ok=>{if(f)return;f=true;clearTimeout(k);c.end(true);ok?si(i):probar(i+1).then(si,no)};
  const k=setTimeout(()=>fin(false),7000);
  c.on('connect',()=>fin(true));c.on('error',()=>fin(false));c.on('close',()=>fin(false));
})}
const partida=eq=>({rev:1,v:'sala',eq,disp:[L.id,null],pos:[0,0],seg:L.seg,meta:L.meta,turno:0,dado:null,usadas:[]});
async function crear(){
  L.v='creando';pintar();
  try{const i=await probar(0);if(L.v!=='creando')return;L.cod=(i+1)+Array.from({length:4},()=>azar([...ABC])).join('');L.mi=0;S=partida([L.nombre,'']);L.v='juego';save();pintar();conectar()}
  catch(e){salir('No se pudo conectar. Revisá internet o jugá con un solo celular.')}
}
function entrar(cod){
  cod=cod.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!/^[1-9][A-Z]{4}$/.test(cod)||+cod[0]>BROKERS.length){err='El código tiene un número y cuatro letras.';return pintar()}
  L.cod=cod;L.v='entrando';S=null;pintar();conectar();
  espera=setTimeout(()=>{if(L.v==='entrando')salir('No encontré esa sala. Revisá el código y que el otro celular esté conectado.')},12000);
}
function salir(m=''){clearTimeout(espera);cli?.end(true);cli=null;L.v='menu';L.cod='';L.mi=null;S=null;err=m;save();pintar()}

// ---------- sonido, vibración, pantalla ----------
function son(f,d){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;o.type='square';g.gain.setValueAtTime(.12,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d)}catch(e){}}
const vibrar=p=>{try{navigator.vibrate?.(p)}catch(e){}};
async function despierto(){try{if(!lock||lock.released)lock=await navigator.wakeLock?.request('screen')}catch(e){}}

// ---------- reglas ----------
function tarjeta(){
  return mezclar(Object.values(P)).slice(0,5).map(v=>{
    const todas=v.split('|');let q=todas.filter(x=>!S.usadas.includes(x));
    if(!q.length){S.usadas=S.usadas.filter(x=>!todas.includes(x));q=todas}
    const x=azar(q);S.usadas.push(x);return x});
}
const aciertos=()=>S.ok.filter(Boolean).length, avance=()=>Math.max(0,aciertos()-S.dado);
function mover(d,m){const i=S.turno,a=S.pos[i];S.pos[i]=Math.min(S.meta,Math.max(0,a+d));S.msg=m;S.v=S.pos[i]>=S.meta?'fin':'mover';cambio()}
function siguiente(){S.turno=1-S.turno;S.dado=null;S.v='turno';cambio()}
function cerrar(){clearInterval(tick);S.v='revisar';cambio()}
function reloj(){let ult=null;const f=()=>{
  const r=Math.min(S.seg*1000,Math.max(0,S.hasta+(puedo()?0:desfase)-Date.now())),s=Math.ceil(r/1000);
  $('#t').textContent=s;$('#b').style.width=r/S.seg/10+'%';
  if(s!==ult){if(ult!==null&&s<=5&&s>0)son(700,.08);if(ult&&!s){son(180,.8);vibrar([300,100,300])}ult=s}
  if(!r&&puedo()){clearInterval(tick);cerrar()}};
  tick=setInterval(f,100);f()}

// ---------- pantallas ----------
const color=c=>{app.style.setProperty('--c',c);document.body.style.background=c};
const LOGO=`<svg class="logo" viewBox="0 0 360 210" role="img" aria-label="Contratiempo"><rect width="360" height="210" rx="22" fill="#ffe14d"/><path d="M22 170h70M22 186h44M250 84h26M196 186h52" stroke="#17171c" stroke-width="5" stroke-linecap="round" opacity=".35"/><g transform="translate(222 48) rotate(-24)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#35c2f0"/><path d="M-20-7h38M-20 7h24" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(300 42) rotate(12)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#fff"/><path d="M-20-7h40M-20 7h26" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(322 112) rotate(28)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#ff86ab"/><path d="M-20-7h34M-20 7h20" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(238 128) rotate(-8)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#fff"/><path d="M-20-7h40M-20 7h26" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(296 176) rotate(10)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#35c2f0"/><path d="M-20-7h36M-20 7h22" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g font-family="Roboto Condensed,sans-serif-condensed,Arial Narrow,sans-serif" font-weight="700" font-size="48" fill="#17171c"><text x="20" y="92">Contra</text><text x="20" y="142">tiempo</text></g></svg>`;
const REGLAS=`<details id="reglas"><summary>Cómo se juega</summary><ol><li>Cada equipo usa su celular. Juega el que tiene el turno; el otro ve lo mismo y controla.</li><li>Una persona describe y su equipo adivina. Se turnan para describir.</li><li>El dado da 0, 1 o 2. Eso se resta a los aciertos.</li><li>Describí las cinco palabras en cualquier orden y tocá las que acierten.</li><li>Avanzan los aciertos menos el dado. El dado nunca hace retroceder.</li><li>Gana quien llega primero a la meta.</li></ol><ul><li>No se puede decir la palabra, ni parte de ella, ni una de su familia, ni traducirla o deletrearla. Tampoco hacer gestos.</li><li>La falta corta el turno y hace retroceder una casilla.</li><li>Acuerden antes si vale una respuesta incompleta, como decir solo el apellido.</li></ul></details>`;
const carrera=()=>`<div class="race">${S.eq.map((e,i)=>`<div><span class="${i===S.turno?'now':''}">${esc(e)}${!local()&&i===L.mi?' (este celular)':''}</span><b>${S.pos[i]} de ${S.meta}</b><div class="bar"><b style="width:${S.pos[i]/S.meta*100}%"></b></div></div>`).join('')}</div>`;
const estado=()=>local()?'':`<div class="net"><span>Sala <b>${L.cod}</b></span><span id="red">${red}</span></div>`;
const ajustes=()=>`<details id="ajustes"><summary>Corregir posiciones</summary><div style="display:grid;gap:8px;margin-top:10px">${S.eq.map((e,i)=>`<div class="pos"><span>${esc(e)}</span><button data-m="${i},-1" aria-label="Restar una casilla a ${esc(e)}">−</button><b>${S.pos[i]}</b><button data-m="${i},1" aria-label="Sumar una casilla a ${esc(e)}">+</button></div>`).join('')}<button class="alt" id="dejar">Salir de la partida</button></div></details>`;
const CORAL='style="background:var(--sun);color:var(--ink)"', SUAVE='style="background:var(--soft)"';
function pintar(){
  clearInterval(tick);const abiertos=[...document.querySelectorAll('details[open]')].map(d=>d.id);let h='';
  const v=L.v==='juego'&&S?S.v:L.v;
  app.className=['menu','creando','entrando','sala','fin'].includes(v)?'dark':'';
  if(app.className)color(FONDO);
  if(v==='menu')h=`${LOGO}<p>Describí cinco palabras antes de que se acabe el tiempo. Dos equipos, un celular cada uno.</p>${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
    <div class="box" style="color:var(--ink)"><label>Nombre de tu equipo<input id="nombre" maxlength="22" value="${esc(L.nombre)}" placeholder="Los veloces" autocomplete="off"></label>
    <label>Tiempo por turno<select id="seg">${[30,45,60].map(s=>`<option value="${s}" ${s==L.seg?'selected':''}>${s} segundos</option>`).join('')}</select></label>
    <label>Puntos para ganar<select id="meta">${[20,30,40].map(s=>`<option value="${s}" ${s==L.meta?'selected':''}>${s}${s==40?' (tablero completo)':''}</option>`).join('')}</select></label>
    <button id="crear" ${CORAL}>Crear sala</button>
    <label>Código de la sala<input id="cod" maxlength="6" value="${esc(L.inv||'')}" placeholder="1ABCD" autocapitalize="characters" autocomplete="off"></label>
    <button id="entrar">Entrar a la sala</button></div>
    <button class="alt" id="uno">Jugar con un solo celular</button>${REGLAS}`;
  if(v==='creando'||v==='entrando')h=`${LOGO}<div class="fill"><h2>${v==='creando'?'Creando la sala…':'Buscando la sala…'}</h2><button class="alt" id="dejar">Cancelar</button></div>`;
  if(v==='sala'){const listo=!!S.disp[1];h=`${LOGO}<div class="fill">${L.mi===0?`<p>${listo?`Entró ${esc(S.eq[1])}. Ya pueden empezar.`:'Pasale este código al otro equipo:'}</p><div class="big code">${L.cod}</div>${listo?`<button id="go" ${CORAL}>Sortear quién empieza</button>`:'<button id="compartir" '+CORAL+'>Compartir enlace</button><p id="copiado" role="status"></p>'}`:`<h2>Ya están en la sala</h2><p>Esperen a que ${esc(S.eq[0])} empiece la partida.</p>`}</div>${estado()}<button class="alt" id="dejar">Salir de la sala</button>`}
  if(L.v==='juego'&&S&&!['sala','fin'].includes(v)){
    const e=esc(S.eq[S.turno]), yo=puedo(), n=S.pos[S.turno];let pie=ajustes();color(COL[S.turno]);
    if(v==='turno'){
      h=`<div class="fill"><h2>${yo&&!local()?'Les toca a ustedes':`Juega ${e}`}</h2><p>${n?`Van por la casilla ${n}.`:'Están en la salida.'}${yo?' El celular lo tiene quien describe.':' Ustedes controlan las faltas.'}</p>
      <div class="die big" id="die" aria-live="polite">${S.dado??'·'}</div><p style="text-align:center">${S.dado==null?'El dado marca cuánto se resta.':S.dado?`Se ${S.dado>1?'restan':'resta'} ${S.dado} a los aciertos.`:'No se resta nada.'}</p>
      ${yo?`<button id="${S.dado==null?'dado':'ya'}">${S.dado==null?'Tirar el dado':'Ver palabras y arrancar'}</button>`:''}</div>`;pie+=REGLAS}
    if(v==='juego'||v==='revisar'){const j=v==='juego';pie='';
      h=`${j?`<div id="t" class="big" role="timer"></div><div class="bar"><b id="b"></b></div>`:`<h2>Fin del turno</h2><p>${e}: ${aciertos()} de 5, menos ${S.dado} del dado.${yo?' Corregí si hace falta.':''}</p>`}
      ${yo?'':`<p>${j?`Describe ${e}. No digan las palabras en voz alta.`:''}</p>`}
      <div class="fill" style="gap:9px">${S.carta.map((w,i)=>`<button class="w" data-w="${i}" aria-pressed="${!!S.ok[i]}" ${yo?'':'disabled'}><i></i><span>${esc(w)}</span></button>`).join('')}</div>
      ${yo?(j?'<button class="alt" id="cortar">Terminar antes</button>':`<button id="ok">${avance()?`Avanzar ${avance()}`:'Quedarse en el lugar'}</button>`):''}
      ${!j||!yo?'<button class="alt" id="falta">Marcar falta: retroceden una casilla</button>':''}`}
    if(v==='mover'){h=`<div class="fill"><h2>${esc(S.msg)}</h2><p>Muevan la ficha de ${e} a la casilla:</p><div class="die big">${n}</div>${yo?`<button id="sig">Pasar el turno</button>`:''}</div>`}
    h=estado()+h+carrera()+pie}
  if(v==='fin'&&S)h=`${LOGO}<div class="fill"><h2>Ganó ${esc(S.eq[S.turno])}</h2>${carrera()}<button id="go" ${CORAL}>Jugar la revancha</button><button class="alt" id="dejar">Salir</button></div>${estado()}`;
  const ya=v==='menu'&&document.activeElement?.id;app.innerHTML=h;
  abiertos.forEach(i=>{const d=document.getElementById(i);if(d)d.open=true});if(ya)document.getElementById(ya)?.focus();
  if(v==='juego'&&S){despierto();reloj()}
}

// ---------- entrada ----------
app.addEventListener('input',e=>{const t=e.target;if(t.id==='nombre')L.nombre=t.value;if(t.id==='seg')L.seg=+t.value;if(t.id==='meta')L.meta=+t.value;if(t.id==='cod')L.inv=t.value;save()});
app.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
  if(d.w!=null){S.ok[d.w]=!S.ok[d.w];son(S.ok[d.w]?1100:300,.07);if(S.v==='juego'&&S.ok.every(Boolean))cerrar();else cambio();return}
  if(d.m){const[i,x]=d.m.split(',').map(Number);S.pos[i]=Math.min(S.meta-1,Math.max(0,S.pos[i]+x));cambio();return}
  const nombre=()=>{err='';L.nombre=L.nombre.trim()||'Equipo '+azar(['Rayo','Cometa','Flecha','Turbo']);save()};
  switch(b.id){
  case'crear':nombre();crear();break;
  case'entrar':nombre();entrar(L.inv||'');break;
  case'uno':nombre();L.cod='';L.mi=0;S=partida([L.nombre,'Equipo rival']);S.turno=Math.floor(Math.random()*2);S.v='turno';L.v='juego';cambio();break;
  case'dejar':if(b.dataset.seguro||L.v!=='juego')salir();else{b.dataset.seguro=1;b.textContent='Tocá otra vez para salir'}break;
  case'compartir':{const u=location.href.split(/[?#]/)[0]+'?sala='+L.cod;try{if(navigator.share)await navigator.share({title:'Contratiempo',text:'Entrá a la sala '+L.cod,url:u});else{await navigator.clipboard.writeText(u);$('#copiado').textContent='Enlace copiado.'}}catch(x){const c=$('#copiado');if(c&&x.name!=='AbortError')c.textContent=u}break}
  case'go':S.pos=[0,0];S.turno=Math.floor(Math.random()*2);S.dado=null;S.v='turno';cambio();break;
  case'dado':{b.disabled=true;const o=$('#die');o.classList.add('go');let n=0;const k=setInterval(()=>{o.textContent=n%3;son(400+n*20,.03);if(++n>9){clearInterval(k);S.dado=Math.floor(Math.random()*3);vibrar(60);cambio()}},80);break}
  case'ya':S.carta=tarjeta();S.ok=[0,0,0,0,0];S.hasta=Date.now()+S.seg*1000;S.v='juego';son(900,.2);cambio();break;
  case'cortar':cerrar();break;
  case'ok':{const a=avance();mover(a,a?`${S.eq[S.turno]} avanza ${a}`:`${S.eq[S.turno]} se queda en el lugar`);break}
  case'falta':clearInterval(tick);mover(-1,'Falta: retroceden una casilla');break;
  case'sig':siguiente();break}
});
const inv=new URLSearchParams(location.search).get('sala');
if(inv){L.inv=inv;if(L.cod&&L.cod!==inv.toUpperCase()){L.v='menu';L.cod='';S=null}try{history.replaceState(null,'',location.pathname)}catch(e){}}
if(L.v!=='juego'||!S){L.v='menu';L.cod='';S=null}
pintar();conectar();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cli&&!cli.connected)cli.reconnect()});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
