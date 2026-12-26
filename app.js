// Contratiempo: juego por equipos, de 2 a 4, con un celular por equipo y los que quieran mirando.
// El estado de la partida (S) viaja completo en cada cambio; gana la revisión (rev) más alta.
{
const BROKERS=window.BROKERS||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const VERSION='11', DADO=[0,0,1,1,2,2], MAX=4, PEER=window.PEER||{};
const RAIZ='contratiempo/v2/', KEY='contratiempo1', ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0, O, 1, I ni L, que se confunden
const valido=c=>c.length===6&&[...c].every(x=>ABC.includes(x));
function codigo(){for(;;){const c=Array.from(crypto.getRandomValues(new Uint32Array(6)),n=>ABC[n%ABC.length]).join('');if(/[A-Z]/.test(c)&&/[0-9]/.test(c))return c}}
const $=s=>document.querySelector(s), app=$('#app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const azar=a=>a[Math.floor(Math.random()*a.length)];
const mezclar=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const COL=['#35c2f0','#ff86ab','#8fdc6a','#ffb454'], FONDO='#17171c';
// L: datos de este celular. S: partida compartida.
let L={v:'menu',id:Math.random().toString(36).slice(2,10),mi:null,cod:'',nombre:'',seg:30,meta:40}, S=null;
let clis=[], ultimo=0, red='sin conexión', err='', tick=null, lock=null, ac=null, espera=null, avisoBaja=null, tocoSalir=0;
try{const g=JSON.parse(localStorage.getItem(KEY)||'{}');L={...L,...g.L};S=g.S||null}catch(e){}
const save=()=>{try{recordar();localStorage.setItem(KEY,JSON.stringify({L,S}))}catch(e){}};
const local=()=>!L.cod, puedo=()=>local()||(!L.ver&&L.mi===S.turno);

// ---------- red ----------
// Los dos celulares usan todos los servidores a la vez: alcanza con que compartan uno.
const enLinea=()=>clis.filter(c=>c.connected), listos=()=>clis.filter(c=>c.connected||c.listo);
function enviar(c,o,retain){c.publish(RAIZ+L.cod,JSON.stringify({...o,de:L.id,ahora:Date.now(),queda:o.hasta?o.hasta-Date.now():0}),{qos:1,retain})}
function publicar(){if(!local()&&S&&!L.ver&&L.v==='juego'){ultimo=Date.now();enLinea().forEach(c=>enviar(c,S,true))}}
function desconectar(){clis.forEach(c=>c.end(true));clis=[]}
function cambio(){S.rev++;S.por=L.id;save();publicar();pintar()}
function recibir(txt,retenido){
  let m;try{m=JSON.parse(txt)}catch(e){return}
  if(!m||m.de===L.id)return;
  // El que entra pregunta; el que ya está en la sala contesta con la partida.
  if(m.hola){publicar();return}
  // Falta marcada desde otro celular: la anota el que está jugando, así no se pisa con las palabras.
  if(m.falta){
    if(L.v==='juego'&&S&&S.fid===m.turno&&puedo()&&['juego','revisar'].includes(S.v)){
      if(S.fids.includes(m.falta))publicar();else{S.fids.push(m.falta);S.faltas=Math.max(0,S.faltas+m.n);son(260,.2);vibrar(120);cambio()}}
    return;
  }
  if(m.baja){
    if(L.v!=='juego'||!S||L.ver||L.mi!==0)return;
    const i=S.disp.indexOf(m.baja);
    if(S.v==='sala'&&i>0){[S.eq,S.disp,S.pos].forEach(a=>a.splice(i,1));return cambio()}
    return publicar();
  }
  // Un equipo nuevo pide lugar y lo anota el celular que creó la sala.
  if(m.pido){
    if(L.v!=='juego'||!S||L.ver||L.mi!==0)return;
    if(S.v==='sala'&&S.eq.length<MAX&&!S.disp.includes(m.pido)){S.eq.push(String(m.nombre||'Equipo').slice(0,22));S.disp.push(m.pido);S.pos.push(0);return cambio()}
    return publicar();
  }
  if(typeof m.rev!=='number'||!Array.isArray(m.eq)||!Array.isArray(m.disp))return;
  if(S&&L.v!=='entrando'){
    if(m.rev<S.rev){if(retenido||Date.now()-ultimo>1000)publicar();return}
    if(m.rev===S.rev&&!((m.por||'')>(S.por||'')))return;
  }
  // El fin del turno se pasa como tiempo restante, porque los relojes de los celulares pueden no coincidir.
  if(m.hasta)m.hasta=(retenido?m.ahora:Date.now())+m.queda;
  S=m;ubicar();save();pintar();
}
// Busca qué lugar tiene este celular en la partida.
function ubicar(){
  const i=S.disp.indexOf(L.ver||L.id);
  if(L.baja&&!L.ver&&i>=0&&S.v==='sala'){L.v='elegir';L.mi=null;return}
  if(i>=0){if(L.v!=='juego'){clearInterval(espera);L.pide=false;L.v='juego'}L.mi=i;return}
  if(L.v==='entrando')clearInterval(espera);
  L.v='elegir';L.mi=null;L.ver='';
}
// Volver a la elección: el que mira solo cambia de lugar; el equipo además pide que lo borren de la sala.
function cambiar(){
  if(L.ver)L.ver='';
  else if(S.v==='sala'&&L.mi>0){
    const f=()=>{if(!L.baja||!S||!S.disp.includes(L.id)){clearInterval(avisoBaja);L.baja=false;return}enLinea().forEach(c=>enviar(c,{baja:L.id},false))};
    L.baja=true;clearInterval(avisoBaja);f();avisoBaja=setInterval(f,2000);
  }
  L.v='elegir';L.mi=null;L.pide=false;clearInterval(espera);save();pintar();
}
function pedir(){L.baja=false;clearInterval(avisoBaja);const f=()=>{if(L.v!=='elegir'||S.v!=='sala'||S.eq.length>=MAX){clearInterval(espera);L.pide=false;if(L.v==='elegir')pintar();return}enLinea().forEach(c=>enviar(c,{pido:L.id,nombre:L.nombre},false))};
  L.pide=true;clearInterval(espera);f();espera=setInterval(f,2000);pintar()}

function est(){red=listos().length?'conectado':'reconectando';const n=$('#red');if(n)n.textContent=red;const d=$('#diag');if(d)d.innerHTML=diagnostico()}
const diagnostico=()=>clis.map(c=>`<li>${esc(c.nombre)}: <b>${c.connected?'conectado':c.listo?'listo, esperando al otro celular':'sin conexión'}</b>${c.error&&!c.connected&&!c.listo?` (${esc(c.error)})`:''}</li>`).join('')+`<li>Internet: <b>${navigator.onLine?'sí':'no'}</b></li><li>Versión ${VERSION}</li>`;
const panel=()=>`<details id="red2"><summary>Estado de la conexión</summary><ul id="diag">${diagnostico()}</ul></details>`;
// Conexión directa entre los dos celulares (WebRTC). El que crea la sala espera; el otro lo llama.
function directo(){
  const cod=L.cod, anfitrion=L.mi===0&&!L.ver;let peer=null,con=[],fin=false,t=null,abierto=0;
  const o={nombre:'Conexión directa',connected:false,listo:false,error:'',
    publish(_,x){con.forEach(k=>{if(k.open)k.send(x)})},
    end(){fin=true;clearInterval(t);peer?.destroy()},
    reconnect(){if(peer&&!peer.destroyed&&peer.disconnected)peer.reconnect();else if(!peer||peer.destroyed)iniciar()}};
  const ver=()=>{o.connected=con.some(k=>k.open);if(clis.includes(o))est()};
  const sumar=k=>{con=con.filter(x=>x.open);con.push(k);abierto=Date.now();
    k.on('open',()=>{ver();if(L.v==='entrando')enviar(o,{hola:1},false);else if(S&&L.v==='juego'&&!L.ver)enviar(o,S,false)});
    k.on('data',x=>{if(fin)return;x=String(x);
      if(anfitrion&&!/"(hola|pido)":/.test(x))con.forEach(z=>{if(z!==k&&z.open)z.send(x)});recibir(x,false)});k.on('close',ver);k.on('error',ver)};
  function iniciar(){
    if(fin)return;const id='contratiempo-v2-'+cod;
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
    if(!anfitrion&&peer.open&&!o.connected&&Date.now()-abierto>7000)sumar(peer.connect('contratiempo-v2-'+cod,{reliable:true}));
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
      else if(S?.v==='sala'&&S.rev===1&&L.mi===0&&!L.ver)enviar(c,S,true);
      else setTimeout(()=>{if(vivo()&&c.connected&&L.v==='juego'&&S&&!L.ver)enviar(c,S,true)},1500);
    })});
    c.on('message',(t,p,k)=>{if(vivo())recibir(p.toString(),k.retain)});
    c.on('close',()=>{if(vivo())est()});c.on('error',e=>{c.error=String(e?.message||'error').slice(0,40)});
  });
}
const partida=eq=>({rev:1,v:'sala',eq,disp:eq.map((_,i)=>i?null:L.id),pos:eq.map(()=>0),seg:L.seg,meta:L.meta,turno:0,dado:null,usadas:[],previas:vistas()});
function crear(){
  L.v='creando';L.cod=codigo();L.mi=0;L.ver='';S=partida([L.nombre]);pintar();conectar();
  const cod=L.cod;setTimeout(()=>{if(L.v==='creando'&&L.cod===cod)salir('No se pudo conectar. Revisá internet, probá con datos móviles o jugá con un solo celular.')},25000);
}
function entrar(cod){
  cod=cod.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!valido(cod)){err='El código tiene 6 letras y números. No usa 0, O, 1, I ni L.';return pintar()}
  L.cod=cod;L.v='entrando';L.mi=null;L.ver='';L.pide=false;S=null;pintar();conectar();
  const fin=Date.now()+40000;clearInterval(espera);
  espera=setInterval(()=>{
    if(L.v!=='entrando')return clearInterval(espera);
    if(Date.now()>fin)return salir(listos().length?'Hay conexión, pero nadie respondió en la sala '+L.cod+'. Dejá el otro celular con la sala abierta en pantalla y probá de nuevo.':'Este celular no pudo conectarse. Probá con otra red o con datos móviles.');
    enLinea().forEach(c=>enviar(c,{hola:1},false));
  },2000);
}
function salir(m=''){if(m&&clis.length&&m.startsWith('Hay')|m.startsWith('Este')|m.startsWith('No se'))m+=' Detalle: '+clis.map(c=>c.nombre.replace('Servidor ','S')+(c.connected||c.listo?' sí':' no')).join(', ')+'. Versión '+VERSION+'.';clearInterval(espera);clearInterval(avisoBaja);L.baja=false;
  // Si un equipo se va antes de empezar, libera su lugar.
  if(S&&S.v==='sala'&&!L.ver&&L.mi>0){enLinea().forEach(c=>enviar(c,{baja:L.id},false));const v=clis;clis=[];setTimeout(()=>v.forEach(c=>c.end(true)),1000)}
  tocoSalir=0;desconectar();L.v='menu';L.cod='';L.mi=null;L.ver='';L.pide=false;S=null;err=m;save();pintar()}

// ---------- sonido, vibración, pantalla ----------
function son(f,d){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;o.type='square';g.gain.setValueAtTime(.12,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d)}catch(e){}}
const vibrar=p=>{try{navigator.vibrate?.(p)}catch(e){}};
async function despierto(){try{if(!lock||lock.released)lock=await navigator.wakeLock?.request('screen')}catch(e){}}

// ---------- reglas ----------
// Lista de todas las palabras; en la partida viajan solo sus números.
const TODAS=Object.entries(P).flatMap(([c,v])=>v.split('|').map(w=>({c,w}))), NUM=new Map(TODAS.map((x,i)=>[x.w,i]));
// Este celular recuerda las palabras que ya salieron, también las de salas anteriores.
function recordar(){if(!S)return;const v=new Set(L.vistas||[]),n=v.size;S.usadas.forEach(i=>TODAS[i]&&v.add(TODAS[i].w));if(v.size!==n)L.vistas=[...v]}
const vistas=()=>(L.vistas||[]).map(w=>NUM.get(w)).filter(i=>i!=null);
function tarjeta(){
  // En una misma sala no se repite ninguna, ni en la revancha. Si se puede, tampoco las de salas anteriores.
  const libres=fuera=>{const f=new Set(fuera),m={};TODAS.forEach((x,i)=>{if(!f.has(i))(m[x.c]=m[x.c]||[]).push(i)});return m};
  let m=libres([...S.usadas,...(S.previas||[]),...vistas()]);
  if(Object.keys(m).length<5){L.vistas=[];S.previas=[];m=libres(S.usadas)}
  if(Object.keys(m).length<5){S.usadas=[];m=libres([])}   // se usaron todas: vuelve a empezar
  // Cinco categorías distintas; primero las que no salieron en las dos tarjetas anteriores.
  const antes=S.cats||[],cs=mezclar(Object.keys(m)).sort((a,b)=>antes.includes(a)-antes.includes(b)).slice(0,5);
  S.cats=[...antes,...cs].slice(-10);
  return mezclar(cs).map(c=>{const n=azar(m[c]);S.usadas.push(n);return TODAS[n].w});
}
const aciertos=()=>S.ok.filter(Boolean).length, avance=()=>Math.max(0,aciertos()-S.dado)-S.faltas;
const signo=n=>n>0?'+'+n:n<0?'−'+-n:'0', nfaltas=()=>S.faltas===1?'1 falta':S.faltas+' faltas';
// Anota o quita una falta. Si no es el celular que juega, le avisa y repite hasta que quede registrada.
function falta(n){
  if(puedo()){S.faltas=Math.max(0,S.faltas+n);return cambio()}
  const id=Math.random().toString(36).slice(2,10),turno=S.fid;let v=0;
  const f=()=>{if(!S||S.fid!==turno||S.fids.includes(id)||v++>8)return clearInterval(k);enLinea().forEach(c=>enviar(c,{falta:id,turno,n},false))};
  const k=setInterval(f,700);f();
}
const control=()=>`<div class="falta"><span>Faltas: <b>${S.faltas}</b><small>Se restan al final</small></span><button data-f="-1" aria-label="Quitar una falta" ${S.faltas?'':'disabled'}>−</button><button data-f="1">Marcar falta</button></div>`;
function mover(d,m){const i=S.turno,a=S.pos[i];S.pos[i]=Math.min(S.meta,Math.max(0,a+d));S.msg=m;S.v=S.pos[i]>=S.meta?'fin':'mover';cambio()}
// Cada equipo recorre las seis caras en orden sorteado antes de volver a mezclarlas:
// cada 6 turnos le tocan dos 0, dos 1 y dos 2, sin repetir número al empezar una vuelta nueva.
function tirar(){
  S.caras=S.caras||{};const k=S.disp[S.turno]||'local'+S.turno;let c=S.caras[k]||{q:[],u:null};
  if(!c.q.length){do c.q=mezclar(DADO);while(c.q[0]===c.u)}
  c.u=c.q.shift();S.caras[k]=c;return c.u;
}
function siguiente(){S.turno=(S.turno+1)%S.eq.length;S.dado=null;S.v='turno';cambio()}
function cerrar(){clearInterval(tick);S.v='revisar';cambio()}
function reloj(){let ult=null;const f=()=>{
  const r=Math.min(S.seg*1000,Math.max(0,S.hasta-Date.now())),s=Math.ceil(r/1000);
  $('#t').textContent=s;$('#b').style.width=r/S.seg/10+'%';
  if(s!==ult){if(ult!==null&&s<=5&&s>0)son(700,.08);if(ult&&!s){son(180,.8);vibrar([300,100,300])}ult=s}
  if(!r&&puedo()){clearInterval(tick);cerrar()}};
  tick=setInterval(f,100);f()}

// ---------- pantallas ----------
const color=c=>{app.style.setProperty('--c',c);document.body.style.background=c};
const LOGO=`<svg class="logo" viewBox="0 0 360 210" role="img" aria-label="Contratiempo"><rect width="360" height="210" rx="22" fill="#ffe14d"/><path d="M22 170h70M22 186h44M250 84h26M196 186h52" stroke="#17171c" stroke-width="5" stroke-linecap="round" opacity=".35"/><g transform="translate(222 48) rotate(-24)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#35c2f0"/><path d="M-20-7h38M-20 7h24" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(300 42) rotate(12)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#fff"/><path d="M-20-7h40M-20 7h26" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(322 112) rotate(28)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#ff86ab"/><path d="M-20-7h34M-20 7h20" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(238 128) rotate(-8)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#fff"/><path d="M-20-7h40M-20 7h26" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(296 176) rotate(10)"><rect x="-34" y="-23" width="68" height="46" rx="8" fill="#35c2f0"/><path d="M-20-7h36M-20 7h22" stroke="#17171c" stroke-width="6" stroke-linecap="round"/></g><g font-family="Roboto Condensed,sans-serif-condensed,Arial Narrow,sans-serif" font-weight="700" font-size="48" fill="#17171c"><text x="20" y="92">Contra</text><text x="20" y="142">tiempo</text></g></svg>`;
const REGLAS=`<details id="reglas"><summary>Cómo se juega</summary><ol><li>Juegan de 2 a 4 equipos, con un celular por equipo. Los demás pueden entrar a la sala con el suyo para ver el cronómetro.</li><li>En cada turno, una persona describe con el celular de su equipo y sus compañeros adivinan. Se turnan para describir.</li><li>El dado da 0, 1 o 2. Eso se resta a los aciertos.</li><li>Describí las cinco palabras en cualquier orden y tocá las que acierten.</li><li>Avanzan los aciertos menos el dado. El dado nunca hace retroceder.</li><li>La tarjeta la ven quien describe y los equipos contrarios, que controlan. Los compañeros que adivinan ven solo el tiempo y el puntaje.</li><li>Gana quien llega primero a la meta.</li></ol><ul><li>No se puede decir la palabra, ni parte de ella, ni una de su familia, ni traducirla o deletrearla. Tampoco hacer gestos.</li><li>Las faltas se marcan sin parar el juego. Al final del turno, cada una resta un punto.</li><li>Acuerden antes si vale una respuesta incompleta, como decir solo el apellido.</li></ul></details>`;
const carrera=()=>`<div class="race">${S.eq.map((e,i)=>`<div class="${i===S.turno?'now':''}"><i style="background:${COL[i]}"></i><span>${esc(e)}${!local()&&i===L.mi?'<small>tu equipo</small>':''}</span><b>${S.pos[i]}</b><div class="bar"><b style="width:${S.pos[i]/S.meta*100}%;background:${COL[i]}"></b></div></div>`).join('')}<p>Gana quien llega a ${S.meta}</p></div>`;
const estado=()=>local()?'':`<div class="net"><span>Sala <b>${L.cod}</b></span><span id="red">${red}</span></div>`;
// Todo lo secundario va en un solo desplegable.
const ajustes=()=>`<details id="ajustes"><summary>Opciones</summary><div class="opc">${L.ver?'':`<b>Corregir puntaje</b>${S.eq.map((e,i)=>`<div class="pos"><span>${esc(e)}</span><button data-m="${i},-1" aria-label="Restar un punto a ${esc(e)}">−</button><b>${S.pos[i]}</b><button data-m="${i},1" aria-label="Sumar un punto a ${esc(e)}">+</button></div>`).join('')}`}${REGLAS}${local()?'':panel()}<button class="alt" id="dejar">Salir de la partida</button></div></details>`;
const CORAL='style="background:var(--sun);color:var(--ink)"', SUAVE='style="background:var(--soft)"';
function pintar(){
  clearInterval(tick);const abiertos=[...document.querySelectorAll('details[open]')].map(d=>d.id);let h='';
  const v=L.v==='juego'&&S?S.v:L.v;
  app.className=['menu','creando','entrando','elegir','sala','fin'].includes(v)?'dark':'';
  if(app.className)color(FONDO);
  if(v==='menu')h=`${LOGO}<p>Describí cinco palabras antes de que se acabe el tiempo. De 2 a 4 equipos, con un celular cada uno.</p>${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
    <div class="box" style="color:var(--ink)"><label>Nombre de tu equipo<input id="nombre" maxlength="22" value="${esc(L.nombre)}" placeholder="Los veloces" autocomplete="off"></label>
    <label>Tiempo por turno<select id="seg">${[30,45,60].map(s=>`<option value="${s}" ${s==L.seg?'selected':''}>${s} segundos</option>`).join('')}</select></label>
    <label>Puntos para ganar<select id="meta">${[20,30,40].map(s=>`<option value="${s}" ${s==L.meta?'selected':''}>${s}${s==40?' (tablero completo)':''}</option>`).join('')}</select></label>
    <button id="crear" ${CORAL}>Crear sala</button></div>
    <div class="box" style="color:var(--ink)"><label>Código de la sala<input id="cod" maxlength="6" value="${esc(L.inv||'')}" placeholder="K7M4XP" autocapitalize="characters" autocomplete="off"></label>
    <button id="entrar">Entrar a la sala</button></div>
    <button class="alt" id="uno">Jugar con un solo celular</button>${REGLAS}<p style="font-size:14px">Versión ${VERSION}</p>`;
  if(v==='creando'||v==='entrando')h=`${LOGO}<div class="fill"><h2>${v==='creando'?'Creando la sala…':'Buscando la sala…'}</h2><button class="alt" id="dejar">Cancelar</button></div>${panel()}`;
  if(v==='elegir'&&S){const lugar=S.v==='sala'&&S.eq.length<MAX;
    h=`${LOGO}<div class="fill"><h2>Sala ${L.cod}</h2>${L.pide?`<p>Pidiendo lugar para ${esc(L.nombre)}. El celular que creó la sala tiene que estar con el juego abierto.</p>`:`${lugar?`<div class="box" style="color:var(--ink)"><label>Nombre de tu equipo<input id="nombre" maxlength="22" value="${esc(L.nombre)}" placeholder="Los veloces" autocomplete="off"></label><button id="equipo" ${CORAL}>Jugar como equipo</button></div>`:`<p>${S.v==='sala'?'Ya hay 4 equipos.':'La partida ya empezó.'} Podés entrar a mirar.</p>`}
    <p>${lugar?'O sumate':'Sumate'} a un equipo para ver el tiempo y el puntaje:</p>${S.eq.map((e,i)=>S.disp[i]===L.id?'':`<button class="w" data-ver="${i}"><i style="background:${COL[i]}"></i><span>${esc(e)}</span></button>`).join('')}`}</div>${panel()}<button class="alt" id="dejar">Cancelar</button>`}
  if(v==='sala'){const listo=S.eq.length>1,yo=L.mi===0&&!L.ver;
    h=`${LOGO}<div class="fill">${yo?`<p>${S.eq.length<MAX?'Pasá este código a los otros equipos y a quienes quieran ver el cronómetro:':'La sala tiene los 4 equipos. Este código también sirve para mirar:'}</p>`:`<h2>${L.ver?'Vas a ver el cronómetro':'Ya están en la sala'}</h2><p>Falta que ${esc(S.eq[0])} empiece la partida.</p>`}<div class="big code">${L.cod}</div>
    <div class="box" style="color:var(--ink);gap:8px">${S.eq.map((e,i)=>`<div class="team"><i style="background:${COL[i]}"></i><b>${esc(e)}${i===L.mi?(L.ver?' (tu equipo)':' (este celular)'):''}</b>${yo&&i?`<button data-q="${i}" ${SUAVE}>Quitar</button>`:''}</div>`).join('')}</div>
    <button id="compartir" ${yo&&listo?'class="alt"':CORAL}>Compartir enlace</button><p id="copiado" role="status"></p>${yo?(listo?`<button id="go" ${CORAL}>Empezar con ${S.eq.length} equipos</button>`:'<p>Tiene que entrar al menos un equipo más.</p>'):''}</div>${L.mi>0||L.ver?'<button class="alt" id="cambiar">Cambiar de equipo</button>':''}${estado()}${panel()}<button class="alt" id="dejar">Salir de la sala</button>`}
  if(L.v==='juego'&&S&&!['sala','fin'].includes(v)){
    const e=esc(S.eq[S.turno]), yo=puedo(), n=S.pos[S.turno];let pie=ajustes();color(COL[S.turno]);
    if(v==='turno'){
      h=`<div class="fill"><h2>${!local()&&S.turno===L.mi?'Les toca a ustedes':`Juega ${e}`}</h2><p>${n?`Van por la casilla ${n}.`:'Están en la salida.'}${yo?' El celular lo tiene quien describe.':S.turno===L.mi?' Este celular va a mostrar el tiempo.':' Acá van a ver las palabras para controlar.'}</p>
      <div class="die big" id="die" aria-live="polite">${S.dado??''}</div><p style="text-align:center">${S.dado==null?'El dado marca cuánto se resta.':S.dado?`Se ${S.dado>1?'restan':'resta'} ${S.dado} a los aciertos.`:'No se resta nada.'}</p>
      ${yo?`<button id="${S.dado==null?'dado':'ya'}">${S.dado==null?'Tirar el dado':'Ver palabras y arrancar'}</button>`:''}</div>`}
    // Ven la tarjeta quien describe y los equipos contrarios. Los compañeros que adivinan ven solo tiempo y puntaje.
    if((v==='juego'||v==='revisar')&&!yo&&S.turno===L.mi){pie='';
      h=`<div class="fill">${v==='juego'?'<h2>Adivinen</h2><div id="t" class="big solo" role="timer"></div><div class="bar"><b id="b"></b></div>':`<h2>Fin del turno de ${e}</h2><div class="die big">${signo(avance())}</div>`}
      <p style="text-align:center;font-size:22px"><b>${aciertos()} de 5</b> palabras${v==='revisar'?`, menos ${S.dado} del dado`:''}${S.faltas?`, ${nfaltas()}`:''}</p></div>`}
    else if(v==='juego'||v==='revisar'){const j=v==='juego',a=avance();pie='';
      h=`${j?`${yo?'':`<p>Juega ${e}. No digan las palabras en voz alta.</p>`}<div id="t" class="big" role="timer"></div><div class="bar"><b id="b"></b></div>`:`<h2>Fin del turno${yo?'':` de ${e}`}</h2><p>${aciertos()} de 5, menos ${S.dado} del dado${S.faltas?`, menos ${nfaltas()}`:''}: <b>${signo(a)}</b>.${yo?' Corregí si hace falta.':''}</p>`}
      <div class="fill" style="gap:9px">${S.carta.map((w,i)=>yo?`<button class="w" data-w="${i}" aria-pressed="${!!S.ok[i]}"><i></i><span>${esc(w)}</span></button>`:`<div class="w ve${S.ok[i]?' si':''}"><i></i><span>${esc(w)}</span>${S.ok[i]?'<small>adivinada</small>':''}</div>`).join('')}</div>
      ${yo?(j?`${local()?control():S.faltas?`<p><b>${nfaltas()}</b>: se restan al final.</p>`:''}<button class="alt" id="cortar">Terminar antes</button>`:`${control()}<button id="ok">${a>0?`Avanzar ${a}`:a<0?`Retroceder ${-a}`:'Quedarse en el lugar'}</button>`):L.ver?(S.faltas?`<p><b>${nfaltas()}</b></p>`:''):control()}`}
    if(v==='mover'){h=`<div class="fill"><h2>${esc(S.msg)}</h2><p>Muevan la ficha de ${e} a la casilla:</p><div class="die big">${n}</div>${yo?`<button id="sig">Pasar el turno</button>`:''}</div>`}
    h=estado()+h+carrera()+(L.ver&&pie?'<button class="alt" id="cambiar">Cambiar de equipo</button>':'')+pie}
  if(v==='fin'&&S)h=`${LOGO}<div class="fill"><h2>Ganó ${esc(S.eq[S.turno])}</h2>${carrera()}${L.ver?'':`<button id="go" ${CORAL}>Jugar la revancha</button>`}<button class="alt" id="dejar">Salir</button></div>${estado()}`;
  const act=document.activeElement,ya=['menu','elegir'].includes(v)&&act?.id,cur=act?.selectionStart;app.innerHTML=h;
  abiertos.forEach(i=>{const d=document.getElementById(i);if(d)d.open=true});if(ya){const n=document.getElementById(ya);n?.focus();try{if(cur!=null)n.setSelectionRange(cur,cur)}catch(e){}}
  if(v==='juego'&&S){despierto();reloj()}
}

// ---------- entrada ----------
app.addEventListener('input',e=>{const t=e.target;if(t.id==='nombre')L.nombre=t.value;if(t.id==='seg')L.seg=+t.value;if(t.id==='meta')L.meta=+t.value;if(t.id==='cod')L.inv=t.value;save()});
app.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
  if(d.w!=null){S.ok[d.w]=!S.ok[d.w];son(S.ok[d.w]?1100:300,.07);if(S.v==='juego'&&S.ok.every(Boolean))cerrar();else cambio();return}
  if(d.ver!=null){L.ver=S.disp[d.ver];L.pide=false;ubicar();save();pintar();return}
  if(d.q){const i=+d.q;[S.eq,S.disp,S.pos].forEach(a=>a.splice(i,1));cambio();return}
  if(d.f){falta(+d.f);if(!puedo())b.disabled=true;return}
  if(d.m){const[i,x]=d.m.split(',').map(Number);S.pos[i]=Math.min(S.meta-1,Math.max(0,S.pos[i]+x));cambio();return}
  const nombre=()=>{err='';L.nombre=L.nombre.trim()||'Equipo '+azar(['Rayo','Cometa','Flecha','Turbo']);save()};
  switch(b.id){
  case'crear':nombre();crear();break;
  case'entrar':err='';entrar(L.inv||'');break;
  case'equipo':nombre();pedir();break;
  case'cambiar':cambiar();break;
  case'uno':nombre();L.cod='';L.mi=0;L.ver='';S=partida([L.nombre,'Equipo rival']);S.turno=Math.floor(Math.random()*2);S.v='turno';L.v='juego';cambio();break;
  case'dejar':if(Date.now()-tocoSalir<5000||L.v!=='juego')salir();else{tocoSalir=Date.now();b.textContent='Tocá otra vez para salir'}break;
  case'compartir':{const u=location.href.split(/[?#]/)[0]+'?sala='+L.cod;try{if(navigator.share)await navigator.share({title:'Contratiempo',text:'Entrá a la sala '+L.cod+' para jugar o ver el cronómetro',url:u});else{await navigator.clipboard.writeText(u);$('#copiado').textContent='Enlace copiado.'}}catch(x){const c=$('#copiado');if(c&&x.name!=='AbortError')c.textContent=u}break}
  case'go':S.pos=S.eq.map(()=>0);S.turno=Math.floor(Math.random()*S.eq.length);S.dado=null;S.caras={};S.v='turno';cambio();break;
  case'dado':{b.disabled=true;const o=$('#die');o.classList.add('go');let n=0;const k=setInterval(()=>{o.textContent=DADO[n%6];son(400+n*20,.03);if(++n>9){clearInterval(k);S.dado=tirar();vibrar(60);cambio()}},80);break}
  case'ya':S.carta=tarjeta();S.ok=[0,0,0,0,0];S.faltas=0;S.fids=[];S.fid=Math.random().toString(36).slice(2,8);S.hasta=Date.now()+S.seg*1000;S.v='juego';son(900,.2);cambio();break;
  case'cortar':cerrar();break;
  case'ok':{const a=avance();mover(a,a>0?`${S.eq[S.turno]} avanza ${a}`:a<0?`${S.eq[S.turno]} retrocede ${-a}`:`${S.eq[S.turno]} se queda en el lugar`);break}
  
  case'sig':siguiente();break}
});
if(S&&Array.isArray(S.usadas))S.usadas=S.usadas.map(x=>typeof x==='string'?NUM.get(x):x).filter(x=>x!=null);
const inv=new URLSearchParams(location.search).get('sala');
if(inv){L.inv=inv;if(L.cod&&L.cod!==inv.toUpperCase()){L.v='menu';L.cod='';S=null}try{history.replaceState(null,'',location.pathname)}catch(e){}}
if(L.v!=='juego'||!S||(L.cod&&(!valido(L.cod)||!S.disp.includes(L.ver||L.id)))){L.v='menu';L.cod='';S=null}
// Con un enlace compartido se entra directo a la sala.
if(inv&&L.v==='menu')entrar(inv);else{pintar();conectar()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;clis.forEach(c=>{if(!c.connected)c.reconnect()});if(L.v==='juego'&&S&&!local())enLinea().forEach(c=>enviar(c,{hola:1},false))});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
