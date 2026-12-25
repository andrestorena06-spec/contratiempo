// Contratiempo: juego por equipos en dos celulares.
// El estado de la partida (S) viaja completo en cada cambio; gana la revisión (rev) más alta.
{
const BROKERS=window.BROKERS||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const VERSION='3', PEER=window.PEER||{};
const RAIZ='contratiempo/v1/', KEY='contratiempo1', ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0, O, 1, I ni L, que se confunden
const valido=c=>c.length===6&&[...c].every(x=>ABC.includes(x));
function codigo(){for(;;){const c=Array.from(crypto.getRandomValues(new Uint32Array(6)),n=>ABC[n%ABC.length]).join('');if(/[A-Z]/.test(c)&&/[0-9]/.test(c))return c}}
const $=s=>document.querySelector(s), app=$('#app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const azar=a=>a[Math.floor(Math.random()*a.length)];
const mezclar=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const COL=['#35c2f0','#ff86ab'], FONDO='#17171c';
// L: datos de este celular. S: partida compartida.
let L={v:'menu',id:Math.random().toString(36).slice(2,10),mi:null,cod:'',nombre:'',seg:30,meta:40}, S=null;
let clis=[], ultimo=0, red='sin conexión', desfase=0, err='', tick=null, lock=null, ac=null, espera=null;
try{const g=JSON.parse(localStorage.getItem(KEY)||'{}');L={...L,...g.L};S=g.S||null}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({L,S}))}catch(e){}};
const local=()=>!L.cod, puedo=()=>local()||L.mi===S.turno;

// ---------- red ----------
// Los dos celulares usan todos los servidores a la vez: alcanza con que compartan uno.
const enLinea=()=>clis.filter(c=>c.connected), listos=()=>clis.filter(c=>c.connected||c.listo);
function enviar(c,o,retain){c.publish(RAIZ+L.cod,JSON.stringify({...o,de:L.id,ahora:Date.now()}),{qos:1,retain})}
function publicar(){if(!local()&&S){ultimo=Date.now();enLinea().forEach(c=>enviar(c,S,true))}}
function desconectar(){clis.forEach(c=>c.end(true));clis=[]}
function cambio(){S.rev++;save();publicar();pintar()}
function recibir(txt,retenido){
  let m;try{m=JSON.parse(txt)}catch(e){return}
  if(!m||m.de===L.id)return;
  // El que entra pregunta; el que ya está en la sala contesta con la partida.
  if(m.hola){if(L.v==='juego'&&S)publicar();return}
  if(typeof m.rev!=='number'||!Array.isArray(m.eq))return;
  if(L.v==='entrando'){
    clearInterval(espera);
    const ya=m.disp.indexOf(L.id);
    if(ya<0&&m.disp[1])return salir('Esa sala ya tiene dos celulares.');
    S=m;L.v='juego';
    if(ya<0){L.mi=1;S.disp[1]=L.id;S.eq[1]=L.nombre;return cambio()}
    L.mi=ya;save();return pintar();
  }
  if(!S)return;
  if(m.rev<S.rev){if(retenido||Date.now()-ultimo>1000)publicar();return}
  if(m.rev===S.rev)return;
  if(!retenido)desfase=Date.now()-m.ahora;
  S=m;
  if(L.mi===1&&!S.disp[1]){S.disp[1]=L.id;S.eq[1]=L.nombre;return cambio()}
  save();pintar();
}
function est(){red=listos().length?'conectado':'reconectando';const n=$('#red');if(n)n.textContent=red;const d=$('#diag');if(d)d.innerHTML=diagnostico()}
const diagnostico=()=>clis.map(c=>`<li>${esc(c.nombre)}: <b>${c.connected?'conectado':c.listo?'listo, esperando al otro celular':'sin conexión'}</b>${c.error&&!c.connected&&!c.listo?` (${esc(c.error)})`:''}</li>`).join('')+`<li>Internet: <b>${navigator.onLine?'sí':'no'}</b></li><li>Versión ${VERSION}</li>`;
const panel=()=>`<details id="red2"><summary>Estado de la conexión</summary><ul id="diag">${diagnostico()}</ul></details>`;
// Conexión directa entre los dos celulares (WebRTC). El que crea la sala espera; el otro lo llama.
function directo(){
  const cod=L.cod, anfitrion=L.mi===0;let peer=null,con=[],fin=false,t=null,abierto=0;
  const o={nombre:'Conexión directa',connected:false,listo:false,error:'',
    publish(_,x){con.forEach(k=>{if(k.open)k.send(x)})},
    end(){fin=true;clearInterval(t);peer?.destroy()},
    reconnect(){if(peer&&!peer.destroyed&&peer.disconnected)peer.reconnect();else if(!peer||peer.destroyed)iniciar()}};
  const ver=()=>{o.connected=con.some(k=>k.open);if(clis.includes(o))est()};
  const sumar=k=>{con=con.filter(x=>x.open);con.push(k);abierto=Date.now();
    k.on('open',()=>{ver();if(L.v==='entrando')enviar(o,{hola:1},false);else if(S)enviar(o,S,false)});
    k.on('data',x=>{if(!fin)recibir(String(x),false)});k.on('close',ver);k.on('error',ver)};
  function iniciar(){
    if(fin)return;const id='contratiempo-v1-'+cod;
    const p=peer=anfitrion?new Peer(id,{debug:0,...PEER}):new Peer({debug:0,...PEER});
    p.on('open',()=>{if(fin)return;o.listo=anfitrion;o.error='';ver();if(anfitrion)salaLista();else sumar(p.connect(id,{reliable:true}))});
    p.on('connection',sumar);
    p.on('disconnected',()=>{o.listo=false;ver()});
    p.on('error',e=>{o.error=e.type||'error';if(['unavailable-id','network','server-error','socket-error','socket-closed','browser-incompatible'].includes(e.type)){o.listo=false;if(!con.some(k=>k.open))p.destroy()}ver()});
  }
  iniciar();
  t=setInterval(()=>{
    if(fin)return;ver();
    if(!peer||peer.destroyed)return iniciar();
    if(peer.disconnected)return peer.reconnect();
    if(!anfitrion&&peer.open&&!o.connected&&Date.now()-abierto>7000)sumar(peer.connect('contratiempo-v1-'+cod,{reliable:true}));
  },3000);
  return o;
}
function salaLista(){if(L.v==='creando'){L.v='juego';save();pintar()}}
function conectar(){
  desconectar();if(local())return;
  const cod=L.cod;
  if(window.Peer)try{clis.push(directo())}catch(e){}
  if(window.mqtt)BROKERS.forEach((u,i)=>{
    const c=mqtt.connect(u,{clientId:'contra_'+Math.random().toString(36).slice(2,14),reconnectPeriod:2500,connectTimeout:10000,keepalive:20});
    c.nombre='Servidor '+(i+1);clis.push(c);const vivo=()=>clis.includes(c);
    c.on('connect',()=>{if(!vivo())return;est();c.subscribe(RAIZ+cod,{qos:1},()=>{
      if(!vivo())return;
      salaLista();
      if(L.v==='entrando')enviar(c,{hola:1},false);
      // Primero se escucha lo guardado; después se publica, para no pisar algo más nuevo.
      else if(S?.v==='sala'&&S.rev===1)enviar(c,S,true);
      else setTimeout(()=>{if(vivo()&&c.connected&&L.v==='juego'&&S)enviar(c,S,true)},1500);
    })});
    c.on('message',(t,p,k)=>{if(vivo())recibir(p.toString(),k.retain)});
    c.on('close',()=>{if(vivo())est()});c.on('error',e=>{c.error=String(e?.message||'error').slice(0,40)});
  });
}
const partida=eq=>({rev:1,v:'sala',eq,disp:[L.id,null],pos:[0,0],seg:L.seg,meta:L.meta,turno:0,dado:null,usadas:[]});
function crear(){
  L.v='creando';L.cod=codigo();L.mi=0;S=partida([L.nombre,'']);pintar();conectar();
  const cod=L.cod;setTimeout(()=>{if(L.v==='creando'&&L.cod===cod)salir('No se pudo conectar. Revisá internet, probá con datos móviles o jugá con un solo celular.')},25000);
}
function entrar(cod){
  cod=cod.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!valido(cod)){err='El código tiene 6 letras y números. No usa 0, O, 1, I ni L.';return pintar()}
  L.cod=cod;L.v='entrando';S=null;pintar();conectar();
  const fin=Date.now()+40000;clearInterval(espera);
  espera=setInterval(()=>{
    if(L.v!=='entrando')return clearInterval(espera);
    if(Date.now()>fin)return salir(listos().length?'Hay conexión, pero nadie respondió en la sala '+L.cod+'. Dejá el otro celular con la sala abierta en pantalla y probá de nuevo.':'Este celular no pudo conectarse. Probá con otra red o con datos móviles.');
    enLinea().forEach(c=>enviar(c,{hola:1},false));
  },2000);
}
function salir(m=''){if(m&&clis.length&&!m.startsWith('Esa sala'))m+=' Detalle: '+clis.map(c=>c.nombre.replace('Servidor ','S')+(c.connected||c.listo?' sí':' no')).join(', ')+'. Versión '+VERSION+'.';clearInterval(espera);desconectar();L.v='menu';L.cod='';L.mi=null;S=null;err=m;save();pintar()}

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
const ajustes=()=>`<details id="ajustes"><summary>Corregir posiciones</summary><div style="display:grid;gap:8px;margin-top:10px">${S.eq.map((e,i)=>`<div class="pos"><span>${esc(e)}</span><button data-m="${i},-1" aria-label="Restar una casilla a ${esc(e)}">−</button><b>${S.pos[i]}</b><button data-m="${i},1" aria-label="Sumar una casilla a ${esc(e)}">+</button></div>`).join('')}<button class="alt" id="dejar">Salir de la partida</button></div></details>`+(local()?'':panel());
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
    <label>Código de la sala<input id="cod" maxlength="6" value="${esc(L.inv||'')}" placeholder="K7M4XP" autocapitalize="characters" autocomplete="off"></label>
    <button id="entrar">Entrar a la sala</button></div>
    <button class="alt" id="uno">Jugar con un solo celular</button>${REGLAS}<p style="font-size:14px">Versión ${VERSION}</p>`;
  if(v==='creando'||v==='entrando')h=`${LOGO}<div class="fill"><h2>${v==='creando'?'Creando la sala…':'Buscando la sala…'}</h2><button class="alt" id="dejar">Cancelar</button></div>${panel()}`;
  if(v==='sala'){const listo=!!S.disp[1];h=`${LOGO}<div class="fill">${L.mi===0?`<p>${listo?`Entró ${esc(S.eq[1])}. Ya pueden empezar.`:'Pasale este código al otro equipo:'}</p><div class="big code">${L.cod}</div>${listo?`<button id="go" ${CORAL}>Sortear quién empieza</button>`:'<button id="compartir" '+CORAL+'>Compartir enlace</button><p id="copiado" role="status"></p>'}`:`<h2>Ya están en la sala</h2><p>Esperen a que ${esc(S.eq[0])} empiece la partida.</p>`}</div>${estado()}${panel()}<button class="alt" id="dejar">Salir de la sala</button>`}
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
if(L.v!=='juego'||!S||(L.cod&&!valido(L.cod))){L.v='menu';L.cod='';S=null}
pintar();conectar();
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;clis.forEach(c=>{if(!c.connected)c.reconnect()});if(L.v==='juego'&&S&&!local())enLinea().forEach(c=>enviar(c,{hola:1},false))});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
