'use strict';
// Laboratorio 7: clasificación de posturas y alertas por episodios.
const DEFAULT_MODEL = 'https://teachablemachine.withgoogle.com/models/iK_ZcbPV4/';
const THRESHOLD = 0.8;
const ALERT_DELAY = 3000;
const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const classes = ['Postura Correcta','Mala Postura','Ausente'];
const normalize = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
// Admite variantes de etiquetas sin depender de mayúsculas, tildes o signos.
function canonical(label){
  const s=normalize(label.replace(/([a-z])([A-Z])/g,'$1 $2')).replace(/[^a-z0-9]+/g,' ').trim();
  if(s==='buenapostura'||s==='posturacorrecta')return 'postura correcta';
  if(s==='malapostura')return 'mala postura';
  if(/\b(ausente|ausencia|pausa|vacio|vacia|away|absent|empty)\b/.test(s)||/sin (persona|usuario)|no (person|user)/.test(s))return 'ausente';
  if(/\b(mala|incorrecta|incorrecto|encorvada|encorvado|bad|poor|wrong)\b/.test(s))return 'mala postura';
  if(/\b(correcta|correcto|buena|bueno|good|correct|recta|recto)\b/.test(s))return 'postura correcta';
  return s;
}
let model, webcam, running=false, busy=false, raf=0, generation=0;
let alerts=0, badSince=null, latched=false, startAt=0, elapsed=0, lastAt=0, prior='unknown', goodMs=0, presentMs=0;
const rows = classes.map((name,i)=>{
  const row=document.createElement('div');row.className='bar';
  const label=document.createElement('div');label.className='bar-label';
  const title=document.createElement('span'), value=document.createElement('strong');
  title.textContent=name;value.textContent='—';label.append(title,value);
  const track=document.createElement('div');track.className='track';
  const fill=document.createElement('div');fill.style.background=['#40dfb9','#fb7185','#facc56'][i];track.append(fill);row.append(label,track);$('bars').append(row);
  return {value,fill};
});
function showState(kind,title,detail){
  $('state').className='state '+kind;
  if($('status').textContent!==title)$('status').textContent=title;
  $('detail').textContent=detail;
}
function resetPending(){badSince=null;latched=false;$('seconds').textContent='0.0 / 3 s';$('countdown').style.width='0%';}
function format(ms){const s=Math.floor(ms/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
function metrics(now){
  $('elapsed').textContent=format(elapsed+(running?now-startAt:0));
  $('ratio').textContent=presentMs>0?Math.round(100*goodMs/presentMs)+'%':'—';
}
function registerAlert(){
  alerts++;$('alerts').textContent=alerts;
  const list=$('history');list.querySelector('.empty')?.remove();
  const entry=document.createElement('li');entry.textContent=new Date().toLocaleTimeString('es-PE')+' — Mala postura continua durante 3 segundos';list.prepend(entry);
  if($('sound').checked && 'speechSynthesis' in window){
    try{const utterance=new SpeechSynthesisUtterance('Corrige tu postura');utterance.lang='es-PE';speechSynthesis.cancel();speechSynthesis.speak(utterance);}catch(e){console.warn(e);}
  }
}
function classify(predictions,now){
  const dt=lastAt?Math.min(now-lastAt,1000):0;
  if(prior==='good'||prior==='bad'){presentMs+=dt;if(prior==='good')goodMs+=dt;}
  // Si la inferencia se interrumpe, no se presume continuidad.
  if(lastAt && now-lastAt>1000)resetPending();
  lastAt=now;
  classes.forEach((name,i)=>{
    const p=predictions.find(x=>canonical(x.className)===normalize(name));
    const value=p?p.probability*100:0;
    rows[i].value.textContent=value.toFixed(1)+'%';rows[i].fill.style.width=value+'%';
  });
  const best=predictions.reduce((a,b)=>a.probability>b.probability?a:b);
  const name=canonical(best.className), confidence=(best.probability*100).toFixed(1)+'%';
  if(best.probability<THRESHOLD){prior='unknown';resetPending();showState('idle','Confianza insuficiente','Ajusta tu posición frente a la cámara. '+confidence);}
  else if(name==='mala postura'){
    prior='bad';if(badSince===null)badSince=now;
    const duration=Math.min(now-badSince,ALERT_DELAY);
    $('seconds').textContent=(duration/1000).toFixed(1)+' / 3 s';$('countdown').style.width=100*duration/ALERT_DELAY+'%';
    if(duration>=ALERT_DELAY){showState('bad','¡Corrige tu postura!',confidence+' de confianza');if(!latched){latched=true;registerAlert();}}
    else showState('pending','Verificando postura','Mantén una postura cómoda. '+confidence);
  }else if(name==='postura correcta'){
    prior='good';resetPending();showState('good','Postura Correcta',confidence+' de confianza');
  }else{
    prior='away';resetPending();showState('away','Usuario Ausente / En Pausa',confidence+' de confianza');
  }
  metrics(now);
}
async function loop(token){
  if(!running||token!==generation)return;
  try{
    webcam.update();
    const {pose,posenetOutput}=await model.estimatePose(webcam.canvas);
    if(!running||token!==generation)return;
    const predictions=await model.predict(posenetOutput);
    if(!running||token!==generation)return;
    ctx.drawImage(webcam.canvas,0,0,canvas.width,canvas.height);
    if(pose){tmPose.drawKeypoints(pose.keypoints,0.5,ctx);tmPose.drawSkeleton(pose.keypoints,0.5,ctx);}
    classify(predictions,performance.now());
    raf=requestAnimationFrame(()=>loop(token));
  }catch(error){if(token===generation){stop();$('error').textContent='Error de inferencia: '+error.message;}}
}
function stop(){
  if(running)elapsed+=performance.now()-startAt;
  running=false;generation++;cancelAnimationFrame(raf);
  if(webcam){webcam.stop();webcam=null;}
  if('speechSynthesis' in window)speechSynthesis.cancel();
  resetPending();prior='unknown';lastAt=0;
  ctx.clearRect(0,0,canvas.width,canvas.height);$('placeholder').hidden=false;
  $('live').textContent='En espera';$('start').disabled=busy;$('stop').disabled=true;$('source').disabled=busy;
  showState('idle','Monitoreo detenido','La cámara está desactivada.');
  rows.forEach(r=>{r.value.textContent='—';r.fill.style.width='0%';});metrics(performance.now());
}
$('start').addEventListener('click',async()=>{
  if(running||busy)return;busy=true;$('start').disabled=true;$('source').disabled=true;$('error').textContent='';
  showState('idle','Cargando modelo','Preparando PoseNet y la cámara.');$('live').textContent='Cargando';
  try{
    const custom=$('source').value.trim();
    if(custom&&!/^https:\/\/teachablemachine\.withgoogle\.com\/models\/[\w-]+\/?$/.test(custom))throw new Error('Ingresa el enlace completo de un modelo Pose de Teachable Machine.');
    if(!window.tmPose)throw new Error('No se pudo cargar la biblioteca Pose.');
    const base=(custom||DEFAULT_MODEL).replace(/\/?$/,'/');
    if(model && typeof model.dispose==='function')model.dispose();
    model=await tmPose.load(base+'model.json',base+'metadata.json');
    const rawLabels=model.getClassLabels();
    const labels=rawLabels.map(canonical);
    if(labels.length!==3||!classes.every(x=>labels.includes(normalize(x))))throw new Error('Clases encontradas: '+rawLabels.join(' / ')+'. Se requieren tres estados equivalentes a Postura Correcta, Mala Postura y Ausente.');
    webcam=new tmPose.Webcam(400,400,true);await webcam.setup();await webcam.play();
    running=true;startAt=performance.now();lastAt=0;prior='unknown';resetPending();
    $('placeholder').hidden=true;$('stop').disabled=false;$('reset').disabled=false;$('live').textContent='En vivo';
    showState('idle','Analizando postura','Espera la primera predicción.');
    loop(++generation);
  }catch(error){stop();$('error').textContent='No se pudo iniciar: '+error.message+'. Comprueba el modelo y el permiso de cámara.';}
  finally{busy=false;$('start').disabled=running;$('source').disabled=running;}
});
$('stop').addEventListener('click',stop);
$('reset').addEventListener('click',()=>{
  alerts=0;elapsed=0;goodMs=0;presentMs=0;startAt=performance.now();lastAt=0;prior='unknown';resetPending();
  $('alerts').textContent='0';const item=document.createElement('li');item.className='empty';item.textContent='Todavía no hay alertas.';$('history').replaceChildren(item);metrics(performance.now());
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)stop();});
window.addEventListener('pagehide',()=>{if(running)stop();});
