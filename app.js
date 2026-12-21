'use strict';
const $=id=>document.getElementById(id);
const listen=$('listen'),show=$('show'),record=$('record'),next=$('next'),wave=$('wave'),statusText=$('status');
const order=questions.map((_,i)=>i);
for(let i=order.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [order[i],order[j]]=[order[j],order[i]];
}
const player=new Audio();
let at=0,heard=false,answered=false,busy=false,recorder,stream,timer,playedBy=null;
const src=()=> 'audio/'+(order[at]+1)+'.mp3';
const number=()=>String(at+1).padStart(2,'0');
const label=(el,icon,title)=>el.innerHTML='<i aria-hidden="true" class="'+icon+'"></i>'+title;
function notice(message=''){
  $('error').textContent=message;
  $('error').hidden=!message;
}
for(let i=0;i<89;i++){
  const bar=document.createElement('b'),x=i/88;
  const amp=Math.sin(Math.PI*x)**.8*(.38+.62*Math.cos(3*Math.PI*x+.76)**2);
  bar.style.cssText='--h:'+(3+amp*(18+48*Math.sin(i*1.74)**2))+'%;--o:'+(.32+.68*Math.sin(Math.PI*x))+';--d:-'+(i*137%600)+'ms';
  wave.append(bar);
}
function idle(){
  statusText.textContent=answered?(at===order.length-1?'Complete':'Answer saved'):heard?'Your turn':'Ready';
  record.disabled=answered;
  next.disabled=at===order.length-1;
  listen.disabled=false;
  label(listen,heard?'repeat':'play',heard?'Replay':'Play question');
  label(record,'mic',answered?'Recorded':'Record answer');
}
function resetQuestion(){
  heard=answered=false;
  $('counter').textContent='Question '+number()+' of '+order.length;
  $('prompt').textContent=questions[order[at]];
  $('prompt').hidden=true;
  show.setAttribute('aria-expanded','false');
  label(show,'eye','Show question');
  player.src=src();
  idle();
}
show.onclick=()=>{
  const visible=$('prompt').hidden;
  $('prompt').hidden=!visible;
  show.setAttribute('aria-expanded',String(visible));
  label(show,visible?'hide':'eye',visible?'Hide question':'Show question');
};
function silence(){
  player.pause();
  document.querySelectorAll('audio').forEach(a=>a.pause());
  if(playedBy && playedBy!==listen)label(playedBy,'volume','Question');
  playedBy=null;
  wave.classList.remove('speaking');
  if(!busy)idle();
}
function speak(button,url){
  if(busy)return;
  const same=playedBy===button;
  silence();
  if(same)return;
  notice();
  playedBy=button;
  player.src=url;
  label(button,'stop','Stop audio');
  if(button===listen){
    heard=true;
    statusText.textContent='Interviewer';
    wave.classList.add('speaking');
    record.disabled=true;
  }
  player.play().catch(e=>{
    if(e.name==='AbortError'||playedBy!==button)return;
    silence();
    notice('Audio could not play. Tap Replay or show the question.');
  });
}
player.onended=silence;
listen.onclick=()=>speak(listen,src());
next.onclick=()=>{
  if(busy||at===order.length-1)return;
  silence();notice();at++;resetQuestion();speak(listen,src());
};
function save(blob){
  const card=document.createElement('article');
  card.innerHTML='<div class="eyebrow"></div><p></p><div class="players"><button></button><audio controls playsinline preload="metadata"></audio></div>';
  card.firstChild.textContent='QUESTION '+number();
  card.querySelector('p').textContent=questions[order[at]];
  const button=card.querySelector('button'),url=src(),a=card.querySelector('audio');
  label(button,'volume','Question');
  button.onclick=()=>speak(button,url);
  a.src=URL.createObjectURL(blob);
  a.onplay=()=>{
    if(busy){a.pause();return}
    if(playedBy)silenceExceptAnswer();
    document.querySelectorAll('audio').forEach(other=>{if(other!==a)other.pause()});
  };
  function silenceExceptAnswer(){
    player.pause();
    if(playedBy!==listen)label(playedBy,'volume','Question');
    playedBy=null;
    wave.classList.remove('speaking');
    idle();
  }
  $('list').prepend(card);
  $('history').hidden=false;
  $('count').textContent=$('list').childElementCount;
  answered=true;
}
function release(){
  clearInterval(timer);
  stream?.getTracks().forEach(t=>t.stop());
  recorder=null;stream=null;busy=false;
  record.classList.remove('live');
  wave.classList.remove('speaking');
  idle();
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
record.onclick=async()=>{
  if(busy){
    if(recorder?.state!=='recording')return;
    const active=recorder;
    record.disabled=true;
    clearInterval(timer);
    statusText.textContent='Saving…';
    await delay(550);
    if(active.state==='recording')active.stop();
    return;
  }
  silence();notice();
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
    notice('Recording needs HTTPS or localhost and a browser with microphone support.');return;
  }
  busy=true;
  record.disabled=next.disabled=listen.disabled=true;
  statusText.textContent='Starting mic…';
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:false,echoCancellation:false,autoGainControl:true}});
    const mimeType=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
    const active=recorder=new MediaRecorder(stream,mimeType?{mimeType}:{});
    const chunks=[];
    let interrupted=false;
    active.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    active.onerror=()=>{interrupted=true};
    stream.getAudioTracks()[0].onended=()=>{interrupted=true;if(active.state==='recording')active.stop()};
    active.onstop=()=>{
      if(active!==recorder)return;
      if(chunks.length)save(new Blob(chunks,{type:chunks[0].type||active.mimeType}));
      release();
      if(!chunks.length)notice('No audio was captured. Check your microphone and try again.');
      else if(interrupted)notice('The microphone disconnected. Check the saved recording.');
    };
    active.onstart=async()=>{
      const started=performance.now();
      statusText.textContent='Get ready…';
      await delay(700);
      if(active!==recorder||active.state!=='recording')return;
      record.disabled=false;
      record.classList.add('live');
      statusText.textContent='Speak now';
      function tick(){
        const s=Math.floor((performance.now()-started)/1000);
        label(record,'stop','Stop '+String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'));
      }
      tick();timer=setInterval(tick,500);
    };
    active.start(1000);
  }catch(e){
    release();
    notice(e.name==='NotAllowedError'?'Allow microphone access in your browser, then tap Record answer.':'Could not start recording. Check your microphone and try again.');
  }
};
resetQuestion();
