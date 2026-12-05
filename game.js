import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { createMultiplayer } from './multiplayer.js?v=rooms6';

(() => {
  const canvas=document.getElementById('game');
  const ui={
    intro:document.getElementById('intro'),finish:document.getElementById('finish'),gameOver:document.getElementById('gameOver'),
    count:document.getElementById('relicCount'),hearts:document.getElementById('hearts'),power:document.getElementById('powerState'),fps:document.getElementById('fpsCounter'),
    message:document.getElementById('message'),objective:document.getElementById('objectiveText'),chapter:document.getElementById('chapterLabel'),
    era:document.getElementById('eraLabel'),weapon:document.getElementById('weaponName'),attackHint:document.getElementById('attackHint'),
    introKicker:document.getElementById('introKicker'),introTitle:document.querySelector('#intro h2'),introText:document.getElementById('introText'),
    finishKicker:document.getElementById('finishKicker'),finishTitle:document.getElementById('finishTitle'),
    finishText:document.getElementById('finishText'),nextButton:document.getElementById('restartButton'),score:document.getElementById('scoreValue'),musicButton:document.getElementById('musicButton'),
    timer:document.getElementById('runTimer'),playerName:document.getElementById('playerName'),characterChoices:[...document.querySelectorAll('input[name="characterChoice"]')],leaderboard:document.getElementById('leaderboard'),leaderboardRows:document.getElementById('leaderboardRows')
  };
  const missions=[
    {era:'ANTIGÜEDAD CLÁSICA · 431 A. C.',year:'431 A. C.',title:'El eco del Olimpo',story:'Cruza Grecia mítica, recupera los fragmentos y encuentra el portal.',sky:'#78c9d8',fog:'#91cbd7',ground:'#759f72',stone:'#667f99',accent:'#f1b75a',weapon:'Macuahuitl de obsidiana',shot:false},
    {era:'ERA MEXICA · 1325',year:'1325',title:'La Calzada del Sol',story:'Cruza cincuenta plataformas; diez se mueven y se hunden un segundo despues de pisarlas.',sky:'#78add7',fog:'#9bbbd3',ground:'#7b9e61',stone:'#8b7464',accent:'#f6b95e',weapon:'Macuahuitl de obsidiana',shot:true},
    {era:'EUROPA MEDIEVAL · 1450',year:'1450',title:'La fortaleza de la niebla',story:'Cruza las plataformas, recupera los fragmentos y encuentra el portal.',sky:'#91a9c5',fog:'#b7c0c8',ground:'#53665c',stone:'#596b7d',accent:'#f0bd71',weapon:'Espada de guardia',shot:true},
    {era:'ERA INDUSTRIAL · 1890',year:'1890',title:'La ciudad de vapor',story:'Atravesa talleres y puentes mecánicos bajo el humo de los relojes.',sky:'#8f9fa6',fog:'#adb7b5',ground:'#777c62',stone:'#59615b',accent:'#ffb56f',weapon:'Martillo de forja',shot:true},
    {era:'FUTURO · 2032',year:'2032',title:'El último horizonte',story:'Alcanza la ciudad flotante y cierra la grieta entre todas las eras.',sky:'#3f668f',fog:'#6d91ae',ground:'#57786e',stone:'#4c6682',accent:'#50f0e2',weapon:'Hoja de fotones',shot:true},
    {era:'REINO DE CENIZA - 2088',year:'2088',title:'La corona de ceniza',story:'Cruza un valle de lava y ceniza entre columnas de basalto y cristales encendidos.',sky:'#332b38',fog:'#76504c',ground:'#342c35',stone:'#55464d',accent:'#ff7848',weapon:'Hoja de magma',shot:true}
  ];
  const PLATFORM_COUNT=50,PLATFORM_SPACING=140,PLATFORM_START_Z=520;
  const CHECKPOINT_PLATFORM_INDEX=Math.floor(PLATFORM_COUNT/2);

  let missionIndex=0,mission,hero,enemies=[],shards=[],platforms=[],running=false,paused=false,done=false,last=0;
  let score=0,campaignScore=0,shake=0,fpsWindowStart=0,fpsFrames=0,renderScale=1,runElapsedMs=0,runRecorded=false,runRecordId='';
  const LEADERBOARD_KEY='puente.leaderboard.v1';
  function readLeaderboard(){try{const rows=JSON.parse(localStorage.getItem(LEADERBOARD_KEY)||'[]');return Array.isArray(rows)?rows.filter(r=>r&&typeof r.name==='string'&&Number.isFinite(r.score)&&Number.isFinite(r.progress)&&Number.isFinite(r.timeMs)).slice(0,50):[]}catch{return[]}}
  function formatRunTime(ms){const total=Math.max(0,Math.floor(ms/1000)),minutes=Math.floor(total/60),seconds=total%60;return String(minutes).padStart(2,'0')+':'+String(seconds).padStart(2,'0')}
  function renderLeaderboard(){
    const rows=readLeaderboard(),scoreLeader=[...rows].sort((a,b)=>b.score-a.score)[0],progressLeader=[...rows].sort((a,b)=>b.progress-a.progress||b.score-a.score)[0],timeLeader=rows.filter(r=>r.completed&&r.timeMs>0).sort((a,b)=>a.timeMs-b.timeMs)[0];
    document.getElementById('topScore').textContent=scoreLeader?`${scoreLeader.name} · ${scoreLeader.score.toLocaleString('es')} pts`:'—';
    document.getElementById('furthestRecord').textContent=progressLeader?`${progressLeader.name} · Mundo ${progressLeader.progress}/${missions.length}`:'—';
    document.getElementById('fastestRecord').textContent=timeLeader?`${timeLeader.name} · ${formatRunTime(timeLeader.timeMs)}`:'Aún sin campaña completa';
    const ranked=[...rows].sort((a,b)=>b.score-a.score||b.progress-a.progress||((a.completed&&b.completed)?a.timeMs-b.timeMs:0)).slice(0,10);
    ui.leaderboardRows.replaceChildren();
    if(!ranked.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.textContent='Todavía no hay partidas guardadas.';tr.append(td);ui.leaderboardRows.append(tr);return}
    ranked.forEach((r,i)=>{const tr=document.createElement('tr');[String(i+1),r.name,r.score.toLocaleString('es'),`Mundo ${r.progress}/${missions.length}`,r.completed?formatRunTime(r.timeMs):'—'].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td)});ui.leaderboardRows.append(tr)})
  }
  function saveRunRecord(completed=false){
    if(runRecorded&&!completed)return;if(completed)runRecorded=true;
    const name=(ui.playerName?.value||'').trim().replace(/\s+/g,' ').slice(0,16)||'Jugador',rows=readLeaderboard();
    const entry={id:runRecordId,name,score:campaignScore+(completed?0:score),progress:completed?missions.length:missionIndex+1,timeMs:completed?runElapsedMs:0,completed,playedAt:Date.now()},oldIndex=rows.findIndex(r=>r.id&&r.id===runRecordId);
    if(oldIndex>=0)rows[oldIndex]=entry;else rows.push(entry);
    rows.sort((a,b)=>b.score-a.score||b.progress-a.progress||((a.completed&&b.completed)?a.timeMs-b.timeMs:0));
    try{localStorage.setItem(LEADERBOARD_KEY,JSON.stringify(rows.slice(0,50)));localStorage.setItem('puente.player.name',name)}catch{}
    renderLeaderboard();
  }
  let characterStyle='itzel';
  try{ui.playerName.value=localStorage.getItem('puente.player.name')||'';characterStyle=localStorage.getItem('puente.character')==='amaru'?'amaru':'itzel'}catch{}
  ui.characterChoices.forEach(input=>{input.checked=input.value===characterStyle});
  document.getElementById('heroName').textContent=characterStyle==='amaru'?'Amaru':'Itzel';
  try{missionIndex=Math.max(0,Math.min(missions.length-1,Number(localStorage.getItem('puente.mission.unlocked'))||0))}catch{}

  const keys={forward:false,back:false,left:false,right:false,jump:false,attack:false,power:false,sprint:false};
  let jumpQueued=false;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(44,16/9,.1,9000);
  camera.position.set(0,250,480);
  const world=new THREE.Group();scene.add(world);
  const multiplayer=createMultiplayer();
  const hemiLight=new THREE.HemisphereLight('#dceeff','#293449',1.45);scene.add(hemiLight);
  const sun=new THREE.DirectionalLight('#ffe5bd',3.1);sun.position.set(-360,620,180);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-620;sun.shadow.camera.right=620;
  sun.shadow.camera.top=650;sun.shadow.camera.bottom=-260;sun.shadow.camera.near=20;sun.shadow.camera.far=1500;
  sun.shadow.bias=-.00012;sun.shadow.normalBias=.025;sun.shadow.radius=3;scene.add(sun);scene.add(sun.target);
  const rimLight=new THREE.DirectionalLight('#a9c9ff',1.35);rimLight.position.set(420,260,-380);scene.add(rimLight);
  const lavaGlow=new THREE.PointLight('#ff5724',620,560,2);lavaGlow.castShadow=false;scene.add(lavaGlow);
  let heroMesh,heroParts={},heroGltf=null,heroMixer=null,heroActions={},heroAction=null,portalMesh,platformLogoMaterial,lavaTexture,lavaFx=null,lavaRingGeometry,lavaDropGeometry,lavaRingMaterial,lavaDropMaterial,lavaTimeUniform={value:0},tauntTexture,flameTexture;
  const remotePlayers=new Map();
  const speakerStates=new Map();
  function makeRemoteAvatar(id,name,style){
    let avatar=remotePlayers.get(id);if(avatar)return avatar;
    const group=new THREE.Group(),body=new THREE.Mesh(new THREE.BoxGeometry(22,34,14),new THREE.MeshStandardMaterial({color:style==='amaru'?'#47789a':'#984052',roughness:.8,flatShading:true}));body.position.y=49;group.add(body);
    const cape=new THREE.Mesh(new THREE.PlaneGeometry(28,42),new THREE.MeshStandardMaterial({color:'#2463a8',side:THREE.DoubleSide,roughness:.9}));cape.position.set(0,50,-10);group.add(cape);
    const head=new THREE.Mesh(new THREE.SphereGeometry(9,9,7),new THREE.MeshStandardMaterial({color:style==='amaru'?'#a96f50':'#bb795c',roughness:.9}));head.position.y=77;group.add(head);
    const labelCanvas=document.createElement('canvas');labelCanvas.width=256;labelCanvas.height=64;const ctx=labelCanvas.getContext('2d');ctx.fillStyle='#101827dd';ctx.beginPath();ctx.roundRect(4,5,248,54,15);ctx.fill();ctx.font='bold 26px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff1c2';ctx.fillText(String(name||'Jugador').slice(0,16),128,41);
    const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(labelCanvas),transparent:true,depthTest:false}));label.position.y=112;label.scale.set(96,24,1);group.add(label);
    const speakingRing=new THREE.Mesh(new THREE.TorusGeometry(22,1.8,6,28),new THREE.MeshBasicMaterial({color:'#ffe17b',transparent:true,opacity:.9}));speakingRing.rotation.x=Math.PI/2;speakingRing.position.y=3;speakingRing.visible=speakerStates.get(id)===true;group.add(speakingRing);
    group.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});world.add(group);avatar={group,goal:null,speakingRing,isSpeaking:speakerStates.get(id)===true};remotePlayers.set(id,avatar);return avatar;
  }
  function clearRemotePlayers(){for(const avatar of remotePlayers.values())world.remove(avatar.group);remotePlayers.clear()}
  window.addEventListener('puente:state',event=>{
    const state=event.detail;if(!state?.player||state.mission!==missionIndex)return;
    const avatar=makeRemoteAvatar(state.player,state.name,state.style);avatar.goal={x:state.x,y:state.y,z:state.z,facing:state.facing};
  });
  window.addEventListener('puente:roster',event=>{
    const active=new Set((event.detail?.players||[]).map(p=>p.id));
    for(const [id,avatar] of remotePlayers)if(!active.has(id)){world.remove(avatar.group);remotePlayers.delete(id);speakerStates.delete(id)}
  });
  window.addEventListener('puente:clear',clearRemotePlayers);
  window.addEventListener('puente:speaking',event=>{const {id,speaking}=event.detail||{};if(!id)return;speakerStates.set(id,!!speaking);const avatar=remotePlayers.get(id);if(avatar){avatar.isSpeaking=!!speaking;avatar.speakingRing.visible=!!speaking}});
  window.addEventListener('puente:peer-left',event=>{const id=event.detail?.id,avatar=remotePlayers.get(id);if(avatar)world.remove(avatar.group);remotePlayers.delete(id);speakerStates.delete(id)});
  let checkpointReached=false,checkpointFlag=null;
  let treeBarkMaterial,treeLeafTexture,treeSimpleTrunkGeometry,treeSimpleCanopyGeometry,treeSimpleLeafMaterials=[],windTrees=[],forestSoilGeometry,forestSoilMaterials=[],forestSoilPositions=[],forestAnimals=[],skyCloudGeometry,skyCloudMaterials=[],skyClouds=[],castleStoneMaterial,dragon=null,ashParticles=null,ashSmoke=null,ashStoneMaterial=null;
  let forestAnimalMaterials=[],forestAnimalBodyGeometry,forestAnimalHeadGeometry,forestAnimalLegGeometry,forestAnimalEarGeometry,platformRockGeometry;
  const blockGeometries=new Map(),voxelBlockMaterials=new Map();
  const projectiles=[];
  const LAVA_SURFACE_Y=-242;
  let musicContext=null,musicMaster=null,musicTimer=null,musicEnabled=true,musicStep=0,musicNextTime=0;
  let sfxMaster=null,sfxConvolver=null,sfxWetGain=null,sfxNoiseBuffer=null,audioCompressor=null;
  const musicMelody=[659.25,0,783.99,0,987.77,0,783.99,0,587.33,0,698.46,0,880,0,698.46,0,659.25,0,783.99,0,987.77,0,1174.66,0,1046.5,0,880,0,783.99,0,698.46,0];
  const musicRoots=[82.41,73.42,65.41,73.42];

  function prepareAudio(){
    try{
      if(!musicContext){const AudioContextType=window.AudioContext||window.webkitAudioContext;if(!AudioContextType)return false;musicContext=new AudioContextType()}
      if(!audioCompressor){audioCompressor=musicContext.createDynamicsCompressor();audioCompressor.threshold.value=-18;audioCompressor.knee.value=18;audioCompressor.ratio.value=3;audioCompressor.attack.value=.004;audioCompressor.release.value=.22;audioCompressor.connect(musicContext.destination)}
      if(!musicMaster){musicMaster=musicContext.createGain();musicMaster.gain.value=0;musicMaster.connect(audioCompressor)}
      if(!sfxMaster){sfxMaster=musicContext.createGain();sfxMaster.gain.value=.68;sfxMaster.connect(audioCompressor)}
      if(!sfxConvolver){
        const sampleRate=musicContext.sampleRate,length=Math.floor(sampleRate*.48),impulse=musicContext.createBuffer(2,length,sampleRate);
        for(let channel=0;channel<2;channel++){const data=impulse.getChannelData(channel);for(let i=0;i<length;i++){const decay=1-i/length;data[i]=(Math.random()*2-1)*decay*decay*decay}}
        sfxConvolver=musicContext.createConvolver();sfxConvolver.buffer=impulse;sfxWetGain=musicContext.createGain();sfxWetGain.gain.value=.16;sfxConvolver.connect(sfxWetGain).connect(audioCompressor)
      }
      const resume=musicContext.resume();if(resume?.catch)resume.catch(()=>{});
      return true;
    }catch(error){console.warn('No se pudo preparar el audio',error);return false}
  }
  function connectSfx(node){node.connect(sfxMaster);node.connect(sfxConvolver)}
  function effectTone(frequency,time,duration,wave,volume,filterType,cutoff,endFrequency,pan=0){
    const oscillator=musicContext.createOscillator(),filter=musicContext.createBiquadFilter(),gain=musicContext.createGain(),panner=musicContext.createStereoPanner();
    oscillator.type=wave;oscillator.frequency.setValueAtTime(frequency,time);if(endFrequency)oscillator.frequency.exponentialRampToValueAtTime(endFrequency,time+duration);
    filter.type=filterType;filter.frequency.setValueAtTime(cutoff,time);filter.Q.value=filterType==='bandpass'?1.2:.7;
    gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(volume,time+.009);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    panner.pan.setValueAtTime(Math.max(-1,Math.min(1,pan)),time);
    oscillator.connect(filter).connect(gain).connect(panner);connectSfx(panner);oscillator.start(time);oscillator.stop(time+duration+.025);
  }
  function effectNoise(time,duration,volume,filterType,cutoff,endCutoff,pan=0){
    const length=Math.ceil(musicContext.sampleRate*1.3);
    if(!sfxNoiseBuffer){sfxNoiseBuffer=musicContext.createBuffer(1,length,musicContext.sampleRate);const data=sfxNoiseBuffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=Math.random()*2-1}
    const source=musicContext.createBufferSource(),filter=musicContext.createBiquadFilter(),gain=musicContext.createGain(),panner=musicContext.createStereoPanner();
    source.buffer=sfxNoiseBuffer;filter.type=filterType;filter.frequency.setValueAtTime(cutoff,time);if(endCutoff)filter.frequency.exponentialRampToValueAtTime(endCutoff,time+duration);filter.Q.value=filterType==='bandpass'?1.4:.7;
    gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(volume,time+.006);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    panner.pan.setValueAtTime(Math.max(-1,Math.min(1,pan)),time);
    source.connect(filter).connect(gain).connect(panner);connectSfx(panner);source.start(time,0,duration);source.stop(time+duration+.02);
  }
  function playSfx(name,pan=0){
    if(!prepareAudio())return;
    const time=musicContext.currentTime+.008;
    if(name==='sword'){
      effectNoise(time,.2,.2,'bandpass',750,3600,pan);effectTone(420,time,.17,'sawtooth',.045,'lowpass',2100,230,pan);
      [710,1080,1570].forEach((frequency,i)=>effectTone(frequency,time+.035+i*.007,.2-i*.035,'sine',.035/(i+1),'highpass',frequency*.7,frequency*.82,pan));
    }else if(name==='swordImpact'){
      effectNoise(time,.14,.3,'lowpass',1200,360,pan);effectTone(118,time,.2,'sine',.3,'lowpass',440,54,pan);effectTone(520,time,.075,'triangle',.075,'bandpass',1100,260,pan);
    }else if(name==='damage'){
      effectNoise(time,.24,.2,'bandpass',1050,320,pan);effectTone(142,time,.28,'triangle',.25,'lowpass',380,68,pan);effectTone(360,time,.12,'sine',.055,'bandpass',700,180,pan);
    }else if(name==='death'){
      [392,311,233,156,104].forEach((frequency,i)=>effectTone(frequency,time+i*.13,.48,'triangle',.13,'lowpass',900,frequency*.72,0));
      effectNoise(time+.12,.9,.13,'lowpass',1050,170,0);effectTone(58,time+.34,.85,'sawtooth',.16,'lowpass',190,38,0);
    }else if(name==='enemyDeath'){
      [1047,784,587,440].forEach((frequency,i)=>effectTone(frequency,time+i*.045,.2,'sine',.055,'highpass',1800,frequency*.78,pan));
      effectNoise(time,.16,.08,'bandpass',1800,750,pan);
    }else if(name==='collect'){
      [784,988,1319].forEach((frequency,i)=>effectTone(frequency,time+i*.065,.18,'sine',.075,'highpass',2200,frequency*1.01,0));
    }else if(name==='jump'){
      effectTone(180,time,.16,'triangle',.09,'lowpass',900,470,0);effectNoise(time,.09,.035,'bandpass',430,1300,0);
    }else if(name==='land'){
      effectNoise(time,.12,.14,'lowpass',620,150,0);effectTone(76,time,.14,'sine',.15,'lowpass',250,48,0);
    }else if(name==='power'){
      [330,495,742,1110].forEach((frequency,i)=>effectTone(frequency,time+i*.035,.22,'triangle',.045,'bandpass',1600,frequency*1.3,0));
      effectNoise(time,.28,.08,'bandpass',500,2500,0);
    }
  }

  function musicTone(frequency,time,duration,wave='triangle',volume=.09,cutoff=2400){
    const oscillator=musicContext.createOscillator(),filter=musicContext.createBiquadFilter(),gain=musicContext.createGain();
    oscillator.type=wave;oscillator.frequency.setValueAtTime(frequency,time);
    filter.type='lowpass';filter.frequency.setValueAtTime(cutoff,time);filter.Q.value=.7;
    gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(volume,time+.012);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    oscillator.connect(filter).connect(gain).connect(musicMaster);oscillator.start(time);oscillator.stop(time+duration+.025);
  }
  function musicKick(time){
    const oscillator=musicContext.createOscillator(),gain=musicContext.createGain();
    oscillator.type='sine';oscillator.frequency.setValueAtTime(145,time);oscillator.frequency.exponentialRampToValueAtTime(43,time+.14);
    gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(.34,time+.006);gain.gain.exponentialRampToValueAtTime(.0001,time+.18);
    oscillator.connect(gain).connect(musicMaster);oscillator.start(time);oscillator.stop(time+.2);
  }
  function musicNoise(time,duration,volume,highpass){
    const length=Math.ceil(musicContext.sampleRate*duration),buffer=musicContext.createBuffer(1,length,musicContext.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++)data[i]=Math.random()*2-1;
    const source=musicContext.createBufferSource(),filter=musicContext.createBiquadFilter(),gain=musicContext.createGain();
    source.buffer=buffer;filter.type='highpass';filter.frequency.setValueAtTime(highpass,time);
    gain.gain.setValueAtTime(volume,time);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    source.connect(filter).connect(gain).connect(musicMaster);source.start(time);source.stop(time+duration);
  }
  function scheduleMusic(){
    if(!musicEnabled||!musicContext||musicContext.state!=='running')return;
    const stepDuration=60/150/4,horizon=musicContext.currentTime+.14;
    while(musicNextTime<horizon){
      const step=musicStep%32,beat=step%16;
      if(step%4===0)musicKick(musicNextTime);
      if(beat===4||beat===12)musicNoise(musicNextTime,.16,.12,1300);
      if(step%2===0)musicNoise(musicNextTime,.045,.035,7200);
      if(musicMelody[step])musicTone(musicMelody[step],musicNextTime,.14,'triangle',.075,3000);
      if(step%4===0){const root=musicRoots[Math.floor(step/8)%musicRoots.length];musicTone(root,musicNextTime,.24,'sawtooth',.12,420);musicTone(root*2,musicNextTime+.012,.16,'square',.035,650)}
      musicStep=(musicStep+1)%32;musicNextTime+=stepDuration;
    }
  }
  function startMusic(){
    if(!musicEnabled)return;
    try{
      if(!prepareAudio())return;
      const now=musicContext.currentTime;musicMaster.gain.cancelScheduledValues(now);musicMaster.gain.setValueAtTime(musicMaster.gain.value,now);musicMaster.gain.linearRampToValueAtTime(.2,now+.35);
      if(musicTimer)return;musicStep=0;musicNextTime=now+.05;scheduleMusic();musicTimer=setInterval(scheduleMusic,25);
    }catch(error){console.warn('No se pudo iniciar la música',error)}
  }
  function setMusicEnabled(enabled){
    musicEnabled=enabled;
    if(ui.musicButton){ui.musicButton.textContent='♫ Música: '+(enabled?'ON':'OFF');ui.musicButton.setAttribute('aria-pressed',String(enabled));ui.musicButton.setAttribute('aria-label',enabled?'Desactivar música':'Activar música')}
    if(enabled)startMusic();
    else{if(musicTimer){clearInterval(musicTimer);musicTimer=null}if(musicContext&&musicMaster){const now=musicContext.currentTime;musicMaster.gain.cancelScheduledValues(now);musicMaster.gain.setValueAtTime(musicMaster.gain.value,now);musicMaster.gain.linearRampToValueAtTime(.0001,now+.18)}}
  }

  function mat(color,rough=.65,metal=.05,emissive=0){
    return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal,emissive,emissiveIntensity:emissive?1.8:0,flatShading:true});
  }
  function getCastleStone(){
    if(castleStoneMaterial)return castleStoneMaterial;
    const c=document.createElement('canvas');c.width=512;c.height=512;const x=c.getContext('2d');
    x.fillStyle='#77746b';x.fillRect(0,0,512,512);
    for(let row=0;row<8;row++)for(let col=-1;col<6;col++){
      const px=col*104+(row%2)*52,py=row*64;
      const shade=93+Math.random()*47|0;x.fillStyle=`rgb(${shade},${shade-2},${shade-7})`;
      x.fillRect(px+2,py+2,100,60);
      x.fillStyle='rgba(235,222,190,.12)';x.fillRect(px+7,py+6,80,3);
      x.fillStyle='rgba(27,28,27,.28)';x.fillRect(px+2,py+57,100,5);
    }
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapNearestFilter;
    castleStoneMaterial=new THREE.MeshStandardMaterial({map:t,color:'#c4bda9',roughness:.95});return castleStoneMaterial;
  }
  function castleBlock(w,h,d,x,y,z){return mesh(getBlockGeometry(w,h,d),getCastleStone(),x,y,z)}
  function makeDragon(){
    const g=new THREE.Group(),scale=mat('#342f35',.78),belly=mat('#85422c',.8),horn=mat('#c1a777',.58),wingMat=new THREE.MeshStandardMaterial({color:'#512f35',roughness:.85,side:THREE.DoubleSide});
    part(g,new THREE.SphereGeometry(43,16,12),scale,0,100,0).scale.set(1,1.12,1.5);
    part(g,new THREE.SphereGeometry(31,14,10),belly,0,77,-12).scale.set(.95,.55,1.2);
    const neck=part(g,new THREE.CylinderGeometry(16,25,68,10),scale,0,132,-43);neck.rotation.x=-.48;
    part(g,new THREE.SphereGeometry(24,14,10),scale,0,160,-76).scale.set(1.1,.8,1.35);
    part(g,new THREE.SphereGeometry(15,12,8),belly,0,151,-96).scale.set(1,.48,1.2);
    for(const side of [-1,1]){
      const h=part(g,new THREE.ConeGeometry(7,34,6),horn,side*14,183,-70);h.rotation.z=side*.43;h.rotation.x=-.22;
      const eye=part(g,new THREE.SphereGeometry(4,8,6),new THREE.MeshBasicMaterial({color:'#ff5a12'}),side*17,165,-96);eye.userData.isDragonEye=true;
      const wing=new THREE.Group();g.add(wing);wing.position.set(side*24,128,6);wing.scale.x=side;
      const shape=new THREE.Shape();shape.moveTo(0,0);shape.quadraticCurveTo(50,78,118,76);shape.lineTo(82,43);shape.quadraticCurveTo(64,16,50,-18);shape.lineTo(21,26);shape.closePath();
      const membrane=new THREE.Mesh(new THREE.ShapeGeometry(shape),wingMat);wing.add(membrane);
      for(const [ax,ay] of [[50,-18],[82,43],[118,76]]){const b=part(wing,new THREE.CylinderGeometry(2,3,Math.hypot(ax,ay),6),horn,ax/2,ay/2,0);b.rotation.z=-Math.atan2(ax,ay)}
      g.userData['wing'+side]=wing;
    }
    const tail=part(g,new THREE.ConeGeometry(15,100,8),scale,0,74,94);tail.rotation.x=Math.PI/2;
    const fire=[];
    for(let i=0;i<36;i++){
      const s=new THREE.Sprite(new THREE.SpriteMaterial({map:getFlameTexture(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.9}));
      s.position.set(0,151,-117-i*60);s.scale.set(34,62,1);s.userData.index=i;g.add(s);fire.push(s);
    }
    // It waits behind the keep and rises over the roof before aiming its fire at Itzel.
    g.userData.fire=fire;g.position.set(0,-150,2605);g.visible=false;world.add(g);
    return{mesh:g,hit:false,elapsed:0};
  }
  function mesh(geometry,material,x=0,y=0,z=0){
    const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;world.add(m);return m;
  }
  function part(parent,geometry,material,x=0,y=0,z=0){
    const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function getBlockGeometry(w,h,d){
    const key=[w,h,d].map(value=>value.toFixed(1)).join('x');
    if(blockGeometries.has(key))return blockGeometries.get(key);
    const geometry=new THREE.BoxGeometry(w,h,d);blockGeometries.set(key,geometry);return geometry;
  }
  function getVoxelBlockMaterial(color){
    if(voxelBlockMaterials.has(color))return voxelBlockMaterials.get(color);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d'),base=new THREE.Color(color);
    ctx.fillStyle=color;ctx.fillRect(0,0,64,64);
    let seed=(parseInt(color.replace('#',''),16)||1)>>>0;
    const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      const delta=(random()-.48)*.18,shade=new THREE.Color(base.r+delta,base.g+delta,base.b+delta);
      ctx.fillStyle='#'+shade.getHexString();ctx.fillRect(x*8,y*8,8,8);
      if(random()>.68){ctx.fillStyle='rgba(20,18,16,.18)';ctx.fillRect(x*8,y*8,4,4)}
    }
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestMipmapNearestFilter;
    const material=new THREE.MeshStandardMaterial({map:texture,roughness:.94,metalness:.01,flatShading:true});
    voxelBlockMaterials.set(color,material);return material;
  }
  function box(w,h,d,color,x,y,z){
    return mesh(getBlockGeometry(w,h,d),getVoxelBlockMaterial(color),x,y,z);
  }
  function cylinder(rt,rb,h,seg,color,x,y,z){
    return mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat(color,.75,.03),x,y,z);
  }
  function getPlatformLogoMaterial(){
    if(platformLogoMaterial)return platformLogoMaterial;
    const logo=document.createElement('canvas');logo.width=logo.height=1024;
    const ctx=logo.getContext('2d');ctx.scale(2,2);ctx.translate(256,256);ctx.rotate(Math.PI);
    ctx.fillStyle='#e9a512';ctx.beginPath();ctx.arc(0,0,250,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-137,-153);ctx.quadraticCurveTo(0,-201,137,-153);ctx.lineTo(171,-31);ctx.quadraticCurveTo(189,102,0,207);ctx.quadraticCurveTo(-189,102,-171,-31);ctx.closePath();ctx.fill();
    ctx.fillStyle='#20283e';ctx.beginPath();ctx.moveTo(-118,-132);ctx.quadraticCurveTo(0,-170,119,-125);ctx.lineTo(143,-30);ctx.quadraticCurveTo(150,76,0,168);ctx.quadraticCurveTo(-99,108,-121,32);ctx.closePath();ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-120,45);ctx.quadraticCurveTo(-91,-61,-8,-93);ctx.quadraticCurveTo(53,-117,116,-90);ctx.quadraticCurveTo(60,-83,20,-53);ctx.quadraticCurveTo(-36,-13,-52,64);ctx.quadraticCurveTo(-24,92,0,108);ctx.quadraticCurveTo(44,79,58,48);ctx.quadraticCurveTo(71,20,42,7);ctx.quadraticCurveTo(11,-8,-24,2);ctx.quadraticCurveTo(20,-28,74,-19);ctx.quadraticCurveTo(132,-7,127,49);ctx.quadraticCurveTo(111,120,0,177);ctx.quadraticCurveTo(-96,124,-120,45);ctx.fill();
    const texture=new THREE.CanvasTexture(logo);texture.colorSpace=THREE.SRGBColorSpace;
    texture.center.set(.5,.5);
    texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    platformLogoMaterial=new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    return platformLogoMaterial;
  }
  function makeCheckpointFlag(platform){
    const flag=new THREE.Group();
    const poleX=platform.x-platform.w*.32,poleZ=platform.z-platform.d*.22;
    const pole=new THREE.Mesh(new THREE.BoxGeometry(5,82,5),mat('#765034',.9));
    pole.position.set(poleX,platform.y+57,poleZ);pole.castShadow=true;flag.add(pole);
    const banner=new THREE.Mesh(new THREE.BoxGeometry(48,42,3),mat('#20283e',.82,.08));
    banner.position.set(poleX+25,platform.y+82,poleZ);banner.castShadow=true;flag.add(banner);
    const logo=new THREE.Mesh(new THREE.PlaneGeometry(34,34),getPlatformLogoMaterial());
    logo.position.set(poleX+25,platform.y+82,poleZ-2);logo.renderOrder=5;flag.add(logo);
    const cap=new THREE.Mesh(new THREE.BoxGeometry(9,8,9),mat('#e9a512',.5,.15));
    cap.position.set(poleX,platform.y+101,poleZ);flag.add(cap);
    platform.group.add(flag);checkpointFlag=flag;
  }

  function getLavaTexture(){
    if(lavaTexture)return lavaTexture;
    const image=document.createElement('canvas');image.width=image.height=768;
    const ctx=image.getContext('2d');
    const base=ctx.createLinearGradient(0,0,768,768);
    base.addColorStop(0,'#170b12');base.addColorStop(.48,'#4b1309');base.addColorStop(1,'#210a10');
    ctx.fillStyle=base;ctx.fillRect(0,0,768,768);
    // Dark, cooled crust islands with glowing orange seams between them.
    for(let i=0;i<115;i++){
      const x=Math.random()*768,y=Math.random()*768,r=18+Math.random()*72;
      const glow=ctx.createRadialGradient(x,y,r*.12,x,y,r*1.25);
      glow.addColorStop(0,'rgba(255,186,57,.96)');glow.addColorStop(.22,'rgba(255,82,12,.88)');
      glow.addColorStop(.56,'rgba(155,30,5,.55)');glow.addColorStop(1,'rgba(65,12,8,0)');
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r*1.25,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=`rgba(${22+Math.random()*16|0},${15+Math.random()*8|0},${19+Math.random()*12|0},.82)`;
      ctx.beginPath();
      for(let p=0;p<9;p++){
        const a=p*Math.PI*2/9+(Math.random()-.5)*.36,rr=r*(.65+Math.random()*.33);
        const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;
        if(!p)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      }
      ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(255,143,24,.72)';ctx.lineWidth=1+Math.random()*2;ctx.stroke();
    }
    for(let i=0;i<70;i++){
      let x=Math.random()*768,y=Math.random()*768;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let j=0;j<4;j++){x+=(Math.random()-.5)*95;y+=(Math.random()-.5)*85;ctx.lineTo(x,y)}
      ctx.strokeStyle='rgba(255,104,16,.38)';ctx.lineWidth=2+Math.random()*4;ctx.stroke();
      ctx.strokeStyle='rgba(255,218,92,.72)';ctx.lineWidth=.8;ctx.stroke();
    }
    lavaTexture=new THREE.CanvasTexture(image);lavaTexture.colorSpace=THREE.SRGBColorSpace;lavaTexture.magFilter=THREE.NearestFilter;lavaTexture.minFilter=THREE.NearestMipmapNearestFilter;
    lavaTexture.wrapS=lavaTexture.wrapT=THREE.RepeatWrapping;lavaTexture.repeat.set(7,7);
    lavaTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    return lavaTexture;
  }
  function createLavaFX(routeStartZ,routeEndZ){
    const hotspotCount=18,dropsPerHotspot=3;
    lavaRingGeometry??=new THREE.BoxGeometry(1,.14,1);
    lavaDropGeometry??=new THREE.BoxGeometry(1,1,1);
    lavaRingMaterial??=new THREE.MeshStandardMaterial({color:'#ff9d3d',emissive:'#ff3508',emissiveIntensity:1.8,roughness:.25,transparent:true,opacity:.82,depthWrite:false});
    lavaDropMaterial??=new THREE.MeshStandardMaterial({color:'#ffd070',emissive:'#ff4a08',emissiveIntensity:2.7,roughness:.2,transparent:true,opacity:.94,depthWrite:false});
    const spouts=Array.from({length:hotspotCount},(_,i)=>({
      x:((i*379)%1700)-850,
      z:routeStartZ+150+((i*937)%(routeEndZ-routeStartZ-300)),
      phase:i*.71,period:1.8+(i%5)*.31,size:6+(i%4)*1.5
    }));
    const rings=new THREE.InstancedMesh(lavaRingGeometry,lavaRingMaterial,hotspotCount);
    const droplets=new THREE.InstancedMesh(lavaDropGeometry,lavaDropMaterial,hotspotCount*dropsPerHotspot);
    rings.frustumCulled=false;droplets.frustumCulled=false;
    rings.renderOrder=2;droplets.renderOrder=3;world.add(rings,droplets);
    lavaFx={spouts,rings,droplets,dropsPerHotspot};
    updateLavaFX(0);
  }
  function updateLavaFX(time){
    if(!lavaFx)return;
    const dummy=new THREE.Object3D();
    lavaFx.spouts.forEach((spout,index)=>{
      const wobble=.5+.5*Math.sin(time*.0032+spout.phase);
      const radius=spout.size*(.78+wobble*.48);
      dummy.position.set(spout.x,LAVA_SURFACE_Y+1.5+wobble*1.4,spout.z);
      dummy.rotation.set(Math.PI/2,0,time*.0006+spout.phase);
      dummy.scale.set(radius,radius,radius);dummy.updateMatrix();lavaFx.rings.setMatrixAt(index,dummy.matrix);
      const cycle=(time*.001+spout.phase)%spout.period;
      for(let drop=0;drop<lavaFx.dropsPerHotspot;drop++){
        const elapsed=cycle-drop*.12,active=elapsed>=0&&elapsed<.92,progress=active?elapsed/.92:0;
        const dropIndex=index*lavaFx.dropsPerHotspot+drop;
        if(active){
          const arc=Math.sin(progress*Math.PI),angle=spout.phase+drop*2.1;
          dummy.position.set(spout.x+Math.cos(angle)*progress*22,LAVA_SURFACE_Y+5+arc*(34+drop*7),spout.z+Math.sin(angle)*progress*24);
          dummy.rotation.set(progress*1.4,angle,progress*2.3);
          const size=(2.4+drop*.55)*(1-progress*.35);dummy.scale.set(size,size*(1.25+arc*.5),size);dummy.updateMatrix();
        }else{dummy.position.set(spout.x,-1000,spout.z);dummy.scale.set(0,0,0);dummy.updateMatrix()}
        lavaFx.droplets.setMatrixAt(dropIndex,dummy.matrix);
      }
    });
    lavaFx.rings.instanceMatrix.needsUpdate=true;lavaFx.droplets.instanceMatrix.needsUpdate=true;
    lavaRingMaterial.emissiveIntensity=1.45+.75*(.5+.5*Math.sin(time*.004));
  }

  function getTreeMaterials(){
    if(treeBarkMaterial)return;
    const bark=document.createElement('canvas');bark.width=256;bark.height=512;
    const barkCtx=bark.getContext('2d');
    const barkGradient=barkCtx.createLinearGradient(0,0,256,0);
    barkGradient.addColorStop(0,'#38291d');barkGradient.addColorStop(.28,'#735139');
    barkGradient.addColorStop(.55,'#4d3828');barkGradient.addColorStop(.82,'#806044');
    barkGradient.addColorStop(1,'#392a20');barkCtx.fillStyle=barkGradient;barkCtx.fillRect(0,0,256,512);
    for(let i=0;i<150;i++){
      const x=Math.random()*256,y=Math.random()*512,w=1+Math.random()*4;
      barkCtx.strokeStyle=i%3?'rgba(30,20,14,.28)':'rgba(205,158,105,.18)';
      barkCtx.lineWidth=w;barkCtx.beginPath();barkCtx.moveTo(x,y);
      barkCtx.bezierCurveTo(x+(Math.random()-.5)*18,y+90,x+(Math.random()-.5)*18,y+220,x+(Math.random()-.5)*22,y+320);
      barkCtx.stroke();
    }
    const barkTexture=new THREE.CanvasTexture(bark);barkTexture.colorSpace=THREE.SRGBColorSpace;barkTexture.magFilter=THREE.NearestFilter;barkTexture.minFilter=THREE.NearestMipmapNearestFilter;
    treeBarkMaterial=new THREE.MeshStandardMaterial({map:barkTexture,color:'#b5a184',roughness:.94});
    const leaves=document.createElement('canvas');leaves.width=leaves.height=256;
    const leafCtx=leaves.getContext('2d');
    const leafGradient=leafCtx.createRadialGradient(128,100,12,128,128,180);
    leafGradient.addColorStop(0,'#819454');leafGradient.addColorStop(.65,'#526d3d');leafGradient.addColorStop(1,'#334b34');
    leafCtx.fillStyle=leafGradient;leafCtx.fillRect(0,0,256,256);
    const leafColors=['rgba(154,169,93,.72)','rgba(66,101,57,.78)','rgba(185,176,111,.58)','rgba(40,76,48,.7)'];
    for(let i=0;i<1050;i++){
      const x=Math.random()*256,y=Math.random()*256,len=3+Math.random()*10;
      leafCtx.save();leafCtx.translate(x,y);leafCtx.rotate((Math.random()-.5)*1.7);
      leafCtx.fillStyle=leafColors[i%leafColors.length];leafCtx.beginPath();
      leafCtx.ellipse(0,0,len,len*.32,0,0,Math.PI*2);leafCtx.fill();leafCtx.restore();
    }
    treeLeafTexture=new THREE.CanvasTexture(leaves);treeLeafTexture.colorSpace=THREE.SRGBColorSpace;treeLeafTexture.magFilter=THREE.NearestFilter;treeLeafTexture.minFilter=THREE.NearestMipmapNearestFilter;
    treeLeafTexture.wrapS=treeLeafTexture.wrapT=THREE.RepeatWrapping;treeLeafTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  }
  function makeTree(x,z,scale=1,variant=0,simple=false){
    getTreeMaterials();
    forestSoilPositions.push({x,z,scale});
    const tree=new THREE.Group();world.add(tree);tree.position.set(x,0,z);tree.scale.setScalar(scale);
    tree.userData.windPhase=z*.012+x*.006;tree.userData.windStrength=simple?.075:.045;windTrees.push(tree);
    const trunkGeometry=simple?(treeSimpleTrunkGeometry??=new THREE.BoxGeometry(12,92,12)):new THREE.BoxGeometry(12,92,12);
    const trunk=new THREE.Mesh(trunkGeometry,treeBarkMaterial);
    trunk.position.y=46;trunk.rotation.z=(variant-1)*.055;trunk.castShadow=true;trunk.receiveShadow=true;tree.add(trunk);
    if(simple){
      const canopyGeometry=treeSimpleCanopyGeometry??=new THREE.BoxGeometry(1,1,1);
      const canopyMaterial=treeSimpleLeafMaterials[missionIndex]??(treeSimpleLeafMaterials[missionIndex]=new THREE.MeshStandardMaterial({map:treeLeafTexture,color:missionIndex===5?'#74504a':'#aebd7a',roughness:.92}));
      for(const [index,position] of [[0,[-22,96,0]],[1,[22,104,4]],[2,[0,126,-2]]]){
        const crown=new THREE.Mesh(canopyGeometry,canopyMaterial);crown.position.set(...position);crown.scale.set(30,25,28);crown.rotation.y=index*1.3;crown.castShadow=false;crown.receiveShadow=false;tree.add(crown);
      }
      trunk.castShadow=false;trunk.receiveShadow=false;
      return tree;
    }
    const branch=(from,to,baseRadius,tipRadius)=>{
      const start=new THREE.Vector3(...from),end=new THREE.Vector3(...to),delta=end.clone().sub(start);
      const limb=new THREE.Mesh(new THREE.BoxGeometry(baseRadius*2,delta.length(),baseRadius*2),treeBarkMaterial);
      limb.position.copy(start.add(end).multiplyScalar(.5));
      limb.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());limb.castShadow=true;limb.receiveShadow=true;tree.add(limb);
    };
    const tips=[[-42,96,-14],[-32,111,22],[0,122,-8],[35,106,-22],[48,92,13],[12,99,35]];
    for(let i=0;i<tips.length;i++){
      const tip=tips[i],startY=48+(i%3)*9;
      branch([0,startY,0],[tip[0]*.62,tip[1]-.17*tip[1],tip[2]*.62],5.2,2.1);
      branch([tip[0]*.62,tip[1]-.17*tip[1],tip[2]*.62],tip,2.3,.9);
      const crown=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({map:treeLeafTexture,color:['#c2c68a','#aebd7a','#d0c48b'][i%3],roughness:.9}));
      crown.position.set(...tip);crown.scale.set(27+(i%2)*5,19+(i%3)*3,24+(i%2)*4);
      crown.rotation.y=i*1.13;crown.castShadow=true;crown.receiveShadow=true;tree.add(crown);
    }
    const crownTop=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({map:treeLeafTexture,color:'#b7c280',roughness:.92}));
    crownTop.position.set(0,125,4);crownTop.scale.set(34,23,29);crownTop.castShadow=true;tree.add(crownTop);
  }
  function makeForestAnimal(x,z,variant=0,scale=1){
    const colors=['#8a6242','#a66a43','#c8baa0'];
    const type=variant%3;
    const fur=forestAnimalMaterials[type]??(forestAnimalMaterials[type]=mat(colors[type],.92));
    const dark=forestAnimalMaterials[type+3]??(forestAnimalMaterials[type+3]=mat(type===2?'#716558':'#44362d',.94));
    forestAnimalBodyGeometry??=new THREE.BoxGeometry(1,1,1);
    forestAnimalHeadGeometry??=new THREE.BoxGeometry(1,1,1);
    forestAnimalLegGeometry??=new THREE.BoxGeometry(5,15,5);
    forestAnimalEarGeometry??=new THREE.BoxGeometry(5,15,5);
    const animal=new THREE.Group();animal.position.set(x,20,z);world.add(animal);
    const add=(geometry,material,position,size)=>{
      const part=new THREE.Mesh(geometry,material);part.position.set(...position);part.scale.set(...size);part.castShadow=false;part.receiveShadow=false;animal.add(part);return part;
    };
    add(forestAnimalBodyGeometry,fur,[0,18,0],[18,10,9]);
    add(forestAnimalBodyGeometry,fur,[0,23,9],[7,10,6]);
    const head=add(forestAnimalHeadGeometry,fur,[0,31,15],[7,7,7]);
    add(forestAnimalHeadGeometry,dark,[0,29,21],[4,3,4]);
    const legs=[];
    for(const lx of [-10,10])for(const lz of [-5,6]){
      const leg=new THREE.Group();leg.position.set(lx,12,lz);animal.add(leg);
      const shin=new THREE.Mesh(forestAnimalLegGeometry,dark);shin.position.y=-4.5;shin.castShadow=false;leg.add(shin);legs.push(leg);
    }
    if(type===0){
      for(const side of [-1,1]){
        const antler=add(forestAnimalLegGeometry,dark,[side*4,40,14],[.55,1.5,.55]);antler.rotation.z=side*.35;
        const tine=add(forestAnimalLegGeometry,dark,[side*7,44,14],[.4,.8,.4]);tine.rotation.z=-side*.45;
      }
    }else if(type===2){
      for(const side of [-1,1]){const ear=add(forestAnimalEarGeometry,fur,[side*4,41,13],[.7,1,.7]);ear.rotation.z=side*.18;}
    }else{
      add(forestAnimalHeadGeometry,fur,[0,24,-12],[5,5,7]);
    }
    forestSoilPositions.push({x,z,scale:Math.max(.62,scale*.72)});
    forestAnimals.push({group:animal,head,legs,x,z,phase:z*.017+x*.009});
  }
  function buildForestSoil(){
    if(!forestSoilPositions.length)return;
    forestSoilGeometry??=new THREE.BoxGeometry(1,1,1);
    const soilColors=['#62513d','#6a533e','#514d43','#51413f','#435052','#563e3b'];
    const soilMaterial=forestSoilMaterials[missionIndex]??(forestSoilMaterials[missionIndex]=getVoxelBlockMaterial(soilColors[missionIndex]));
    const soil=new THREE.InstancedMesh(forestSoilGeometry,soilMaterial,forestSoilPositions.length);
    const dummy=new THREE.Object3D();
    forestSoilPositions.forEach((location,index)=>{
      dummy.position.set(location.x,-110,location.z);dummy.scale.set(184*location.scale,260,184*location.scale);dummy.rotation.set(0,0,0);dummy.updateMatrix();soil.setMatrixAt(index,dummy.matrix);
    });
    soil.instanceMatrix.needsUpdate=true;soil.castShadow=false;soil.receiveShadow=true;world.add(soil);
  }
  function buildSkyClouds(routeStartZ,routeEndZ){
    skyCloudGeometry??=new THREE.BoxGeometry(1,1,1);
    const cloudColors=['#e9f4ff','#fff0d9','#e8e5ef','#dfe6ea','#c6f3f2','#b77578'];
    const cloudMaterial=skyCloudMaterials[missionIndex]??(skyCloudMaterials[missionIndex]=new THREE.MeshStandardMaterial({color:cloudColors[missionIndex],roughness:1,metalness:0}));
    for(let i=0;i<10;i++){
      const side=i%2===0?-1:1,baseX=side*(520+(i%3)*105),baseY=430+(i%4)*48;
      const baseZ=routeStartZ+180+(routeEndZ-routeStartZ-360)*(i+.5)/10;
      const cloud=new THREE.Group();cloud.position.set(baseX,baseY,baseZ);world.add(cloud);
      for(let puff=0;puff<5;puff++){
        const shape=new THREE.Mesh(skyCloudGeometry,cloudMaterial);
        shape.position.set((puff-2)*48,(puff%2)*18-7,Math.sin(puff*2.3)*25);
        const size=58+(puff%3)*20;shape.scale.set(size,size*(.48+(puff%2)*.12),size*.62);
        shape.castShadow=false;shape.receiveShadow=false;cloud.add(shape);
      }
      skyClouds.push({group:cloud,x:baseX,y:baseY,phase:i*1.7,side});
    }
  }

  function resize(){
    const rect=canvas.getBoundingClientRect();
    const cw=Math.max(320,rect.width),ch=Math.max(180,rect.height);
    const scale=Math.min(renderScale,cw<700?.85:1,2048/cw,1440/ch,Math.sqrt(2949120/(cw*ch)));
    const rw=Math.round(cw*scale),rh=Math.round(ch*scale);
    renderer.setSize(rw,rh,false);
    renderer.domElement.style.width='100%';renderer.domElement.style.height='100%';
    camera.aspect=cw/ch;camera.updateProjectionMatrix();
  }
  addEventListener('resize',resize);

  function clearWorld(){
    while(world.children.length)world.remove(world.children[0]);
  }
  function makeHero(){
    const g=new THREE.Group();
    const isAmaru=characterStyle==='amaru';
    const skin=mat(isAmaru?'#a96f50':'#bb795c',.84),hair=mat(isAmaru?'#241a18':'#281923',.88),cloth=mat(isAmaru?'#315d85':'#7b2f48',.82);
    const leather=mat('#3d3945',.82),gold=mat('#e6b45e',.38,.55),steel=mat('#c5d5df',.28,.72);
    const turquoise=mat('#36aeb0',.38,.25),capeMat=new THREE.MeshStandardMaterial({color:isAmaru?'#9b382f':'#2463a8',roughness:.82,flatShading:true,side:THREE.DoubleSide});
    const cape=part(g,new THREE.PlaneGeometry(isAmaru?34:30,46,1,2),capeMat,0,48,-10);
    cape.rotation.x=.08;
    part(g,new THREE.BoxGeometry(26,2,2),gold,0,24,-10);
    part(g,new THREE.CylinderGeometry(11,14,29,8),cloth,0,59,0);
    part(g,new THREE.BoxGeometry(isAmaru?30:22,19,7),mat(isAmaru?'#47789a':'#984052',.78),0,63,5);
    part(g,new THREE.BoxGeometry(4,14,2),isAmaru?turquoise:gold,0,63,9);
    part(g,new THREE.CylinderGeometry(12,12,5,10),leather,0,43,0);
    part(g,new THREE.CylinderGeometry(12,17,18,8),cloth,0,33,0);
    part(g,new THREE.TorusGeometry(12,1.5,5,16),gold,0,44,0).rotation.x=Math.PI/2;
    part(g,new THREE.BoxGeometry(7,6,3),gold,0,43,12);
    const head=part(g,new THREE.SphereGeometry(8,12,10),skin,0,82,0);
    head.scale.set(1,1.08,.88);
    if(isAmaru){
      part(g,new THREE.SphereGeometry(9,10,8),hair,0,85,-1).scale.set(1,.72,.9);
      for(const side of [-1,1])part(g,new THREE.SphereGeometry(3.2,7,5),hair,side*7,82,-1).scale.set(.8,1,.8);
      part(g,new THREE.BoxGeometry(15,2,2),gold,0,88,7);
      const feather=part(g,new THREE.ConeGeometry(3.6,13,5),turquoise,5,98,-1);feather.rotation.z=-.2;
      part(g,new THREE.SphereGeometry(5,8,6),gold,-12,67,0).scale.set(1,.8,.8);
      part(g,new THREE.SphereGeometry(5,8,6),gold,12,67,0).scale.set(1,.8,.8);
    }else{
      part(g,new THREE.SphereGeometry(9,12,8),hair,0,85,-2);
      part(g,new THREE.SphereGeometry(7,10,8),hair,0,77,-6).scale.set(1,1,.8);
      part(g,new THREE.CylinderGeometry(2.8,2.1,29,7),hair,0,62,-10);
      part(g,new THREE.TorusGeometry(8.2,1.1,5,16),gold,0,84,0).rotation.x=Math.PI/2;
      part(g,new THREE.TorusGeometry(8.5,.9,5,16),turquoise,0,82,0).rotation.x=Math.PI/2;
      for(let i=0;i<3;i++){
        const feather=part(g,new THREE.ConeGeometry(3.2,19,5),mat(['#db5b58','#e8b758','#39aeb0'][i],.55),-4+i*4,99,-1);
        feather.rotation.z=(i-1)*.18;
      }
      part(g,new THREE.SphereGeometry(7,8,6),gold,-14,68,0).scale.set(1,.8,.8);
      part(g,new THREE.SphereGeometry(7,8,6),gold,14,68,0).scale.set(1,.8,.8);
    }
    const armOffset=isAmaru?17:15;
    const leftArm=new THREE.Group();leftArm.position.set(-armOffset,66,0);g.add(leftArm);
    part(leftArm,new THREE.CylinderGeometry(4.5,5,18,7),leather,0,-10,0);
    part(leftArm,new THREE.SphereGeometry(6,8,6),gold,0,0,0);
    part(leftArm,new THREE.CylinderGeometry(3.4,4,9,7),skin,0,-22,0);
    part(leftArm,new THREE.SphereGeometry(4,8,6),skin,0,-28,1);
    const rightArm=new THREE.Group();rightArm.position.set(armOffset,66,0);g.add(rightArm);
    part(rightArm,new THREE.CylinderGeometry(4.5,5,18,7),leather,0,-10,0);
    part(rightArm,new THREE.SphereGeometry(6,8,6),gold,0,0,0);
    part(rightArm,new THREE.CylinderGeometry(3.4,4,9,7),skin,0,-22,0);
    part(rightArm,new THREE.SphereGeometry(4,8,6),skin,0,-28,1);
    const leftLeg=new THREE.Group();leftLeg.position.set(-6,25,0);g.add(leftLeg);
    part(leftLeg,new THREE.CylinderGeometry(4.2,4.8,19,7),leather,0,-9,0);
    part(leftLeg,new THREE.BoxGeometry(10,8,15),mat('#302a39',.8),0,-20,3);
    part(leftLeg,new THREE.BoxGeometry(11,2,16),gold,0,-24,3);
    const rightLeg=new THREE.Group();rightLeg.position.set(6,25,0);g.add(rightLeg);
    part(rightLeg,new THREE.CylinderGeometry(4.2,4.8,19,7),leather,0,-9,0);
    part(rightLeg,new THREE.BoxGeometry(10,8,15),mat('#302a39',.8),0,-20,3);
    part(rightLeg,new THREE.BoxGeometry(11,2,16),gold,0,-24,3);
    part(rightArm,new THREE.BoxGeometry(3,24,2),steel,8,-8,3);
    part(rightArm,new THREE.ConeGeometry(2.8,8,4),steel,8,8,3);
    part(rightArm,new THREE.BoxGeometry(13,3,4),gold,8,-21,3);
    part(rightArm,new THREE.CylinderGeometry(2,2.5,8,6),leather,8,-27,3);
    g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
    g.scale.setScalar(1.1);
    world.add(g);heroMesh=g;heroParts={leftArm,rightArm,leftLeg,rightLeg,cape};
    if(heroGltf&&!isAmaru)installHeroModel();
  }
  function installHeroModel(){
    if(!heroGltf||!heroMesh)return;
    heroMixer?.stopAllAction();heroMixer=null;heroActions={};heroAction=null;
    const previous=heroMesh;
    const wrapper=new THREE.Group();
    const model=heroGltf.scene;
    if(model.parent)model.parent.remove(model);
    model.rotation.set(0,0,0);model.position.set(0,0,0);model.scale.set(1,1,1);
    wrapper.add(model);wrapper.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
    // The GLB's unscaled bounds are only about 0.19 units tall. Clamping to
    // 1 made the playable model roughly five times too small in the scene.
    const height=Math.max(.001,size.y),scale=66/height;
    model.scale.setScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
    model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.side=THREE.DoubleSide}}});
    wrapper.updateMatrixWorld(true);
    world.add(wrapper);world.remove(previous);heroMesh=wrapper;heroParts=null;
    heroMixer=new THREE.AnimationMixer(model);
    for(const clip of heroGltf.animations){
      const name=clip.name.toLowerCase(),action=heroMixer.clipAction(clip);
      if(/idle|stand|rest/.test(name)&&!heroActions.idle)heroActions.idle=action;
      if(/walk/.test(name)&&!heroActions.walk)heroActions.walk=action;
      if(/run|sprint/.test(name)&&!heroActions.run)heroActions.run=action;
      if(/attack|hit|strike/.test(name)&&!heroActions.attack)heroActions.attack=action;
      if(/special|power|ability|cast/.test(name)&&!heroActions.power)heroActions.power=action;
      if(/hit|hurt|damage/.test(name)&&!heroActions.hit)heroActions.hit=action;
      if(/death|die|dead/.test(name)&&!heroActions.death)heroActions.death=action;
    }
    heroActions.idle??=heroMixer.clipAction(heroGltf.animations[0]);
    if(heroActions.idle){heroActions.idle.play();heroAction=heroActions.idle}
  }
  function loadHeroModel(){
    new GLTFLoader().load('./assets/Itzel.glb',gltf=>{
      heroGltf=gltf;
      if(heroMesh&&characterStyle==='itzel')installHeroModel();
      console.info('Personaje 3D y animaciones cargados:',gltf.animations.map(a=>a.name));
    },undefined,error=>console.warn('No se pudo cargar el personaje 3D; se conserva el personaje integrado.',error));
  }
  function applyCharacterChoice(style){
    characterStyle=style==='amaru'?'amaru':'itzel';
    document.getElementById('heroName').textContent=characterStyle==='amaru'?'Amaru':'Itzel';
    try{localStorage.setItem('puente.character',characterStyle)}catch{}
    if(heroMesh?.parent)heroMesh.parent.remove(heroMesh);
    heroMixer?.stopAllAction();heroMixer=null;heroActions={};heroAction=null;heroMesh=null;heroParts={};
    makeHero();
  }
  function getPlayerName(){return (ui.playerName.value||'').trim().replace(/\s+/g,' ').slice(0,16)}
  function updateHeroAnimation(dt,time){
    if(!heroMixer)return;
    const pace=Math.hypot(hero.vx,hero.vz);
    const desired=hero.hp<=0&&heroActions.death?heroActions.death:
      keys.power&&heroActions.power?heroActions.power:
      hero.attackTimer>0&&heroActions.attack?heroActions.attack:
      hero.invuln>78&&heroActions.hit?heroActions.hit:
      pace>4.1?(heroActions.run||heroActions.walk||heroActions.idle):
      pace>.35?(heroActions.walk||heroActions.idle):heroActions.idle;
    if(desired&&desired!==heroAction){
      if([heroActions.attack,heroActions.power,heroActions.hit,heroActions.death].includes(desired)){
        desired.reset();desired.setLoop(THREE.LoopOnce,1);desired.clampWhenFinished=true;
      }
      else desired.setLoop(THREE.LoopRepeat,Infinity);
      desired.enabled=true;desired.crossFadeFrom(heroAction||desired,.16,true);desired.play();heroAction=desired;
    }
    heroMixer.update(Math.min(dt,50)/1000);
  }
  function makeMexicaWarrior(e,i){
    const g=new THREE.Group();
    const skin=mat('#a96e50',.88),armor=mat('#8f3c32',.78),dark=mat('#332a2c',.9),gold=mat('#e8b65d',.42,.3),turquoise=mat('#329e94',.5,.12);
    part(g,new THREE.CylinderGeometry(10,14,28,8),armor,0,48,0);
    part(g,new THREE.BoxGeometry(24,20,9),turquoise,0,54,4);
    part(g,new THREE.TorusGeometry(12,2,6,16),gold,0,34,0).rotation.x=Math.PI/2;
    part(g,new THREE.SphereGeometry(8,12,10),skin,0,76,0);
    part(g,new THREE.SphereGeometry(8.8,10,8),dark,0,82,-1).scale.set(1,.55,.9);
    part(g,new THREE.BoxGeometry(17,4,14),gold,0,84,1);
    part(g,new THREE.SphereGeometry(2,8,6),dark,-3,76,-7);
    part(g,new THREE.SphereGeometry(2,8,6),dark,3,76,-7);
    for(let feather=0;feather<3;feather++){
      const plume=part(g,new THREE.ConeGeometry(3,23,5),mat(['#d44e46','#e2b452','#36a79a'][feather],.62),-5+feather*5,101,-2);
      plume.rotation.z=(feather-1)*.16;
    }
    for(const side of [-1,1]){
      const arm=part(g,new THREE.CylinderGeometry(4,5,23,7),armor,side*17,50,0);arm.rotation.z=side*.12;
      part(g,new THREE.SphereGeometry(5,8,6),skin,side*18,37,1);
      part(g,new THREE.CylinderGeometry(4,4.5,22,7),dark,side*7,20,0);
      part(g,new THREE.BoxGeometry(11,7,15),dark,side*7,8,4);
    }
    const shaft=part(g,new THREE.CylinderGeometry(1.5,2,68,6),dark,25,52,-1);shaft.rotation.z=-.08;
    const spearTip=part(g,new THREE.ConeGeometry(4,16,5),gold,25,94,-1);spearTip.rotation.z=-.08;
    part(g,new THREE.BoxGeometry(17,25,4),dark,-17,47,-7);
    part(g,new THREE.BoxGeometry(10,15,2),gold,-17,47,-10);
    const bubble=new THREE.Sprite(new THREE.SpriteMaterial({map:getTauntTexture(),transparent:true,depthTest:false,depthWrite:false}));
    bubble.position.set(0,115,0);bubble.scale.set(65,18,1);bubble.visible=false;g.add(bubble);
    e.tauntSprite=bubble;e.tauntTimer=0;e.taunted=false;e.fireEyes=[];
    g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
    world.add(g);e.mesh=g;
  }
  function makeEnemy(e,i){
    if(missionIndex===1){makeMexicaWarrior(e,i);return;}
    const g=new THREE.Group();
    const scale=e.boss?1.45:e.type==='brute'?1.16:e.type==='wisp' ? .86 : 1;
    const ghostColor=e.boss?'#7954bd':e.type==='brute'?'#715278':e.type==='wisp'?'#587fba':'#665caa';
    const glowColor=e.boss?'#953fff':e.type==='brute'?'#f06b53':e.type==='wisp'?'#53e7ff':'#45b8d8';
    const ghostOpacity=e.type==='wisp' ? .58 : e.type==='brute' ? .82 : .72;
    const ghostMat=new THREE.MeshStandardMaterial({
      color:ghostColor,roughness:.4,metalness:.08,
      emissive:glowColor,emissiveIntensity:e.type==='wisp'?1.45:1.15,
      transparent:true,opacity:ghostOpacity,depthWrite:false,side:THREE.DoubleSide,flatShading:true
    });
    const trimMat=new THREE.MeshStandardMaterial({color:'#a9f4ff',roughness:.3,emissive:'#53dfff',emissiveIntensity:1.7,transparent:true,opacity:.86,depthWrite:false,side:THREE.DoubleSide});
    const robe=part(g,makeGhostShroudGeometry(i),ghostMat,0,0,0);
    const veilMat=new THREE.MeshStandardMaterial({color:'#9eeeff',roughness:.3,emissive:'#368dc0',emissiveIntensity:.8,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
    const veil=part(g,makeGhostShroudGeometry(i+2),veilMat,0,1,0);veil.scale.set(1.08,1.03,1.08);
    part(g,new THREE.SphereGeometry(e.type==='wisp'?8:e.type==='brute'?13:11,10,8),ghostMat,0,e.type==='wisp'?46:48,0);
    part(g,new THREE.TorusGeometry(12,2.2,5,12),trimMat,0,44,0).rotation.x=Math.PI/2;
    const eyeMat=new THREE.MeshStandardMaterial({color:'#ff382d',emissive:'#ff1000',emissiveIntensity:2.8,roughness:.2});
    const eyeY=e.boss?69:49;
    part(g,new THREE.SphereGeometry(e.boss?3.7:3,10,8),eyeMat,-4,eyeY,-9);
    part(g,new THREE.SphereGeometry(e.boss?3.7:3,10,8),eyeMat,4,eyeY,-9);
    const fireMat=new THREE.SpriteMaterial({map:getFlameTexture(),transparent:true,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false});
    e.fireEyes=[];
    for(const side of [-1,1]){
      const flame=new THREE.Sprite(fireMat.clone());flame.position.set(side*4,eyeY+1,-11);flame.scale.set(e.boss?8:7,e.boss?17:15,1);g.add(flame);e.fireEyes.push(flame);
    }
    if(e.boss||e.type==='stalker'){
      if(e.boss){
        part(g,new THREE.CylinderGeometry(4.5,5.5,12,8),ghostMat,0,57,0);
        part(g,new THREE.SphereGeometry(10,12,10),ghostMat,0,68,0);
      }
      part(g,new THREE.CylinderGeometry(10,14,e.boss?28:22,8),ghostMat,0,e.boss?37:34,0);
      part(g,new THREE.BoxGeometry(e.boss?18:15,13,4),trimMat,0,e.boss?39:35,13);
      part(g,new THREE.TorusGeometry(e.boss?15:12,2.1,5,12),trimMat,0,23,0).rotation.x=Math.PI/2;
      for(const side of [-1,1]){
        part(g,new THREE.SphereGeometry(7,8,6),ghostMat,side*16,e.boss?47:43,0);
        const upper=part(g,new THREE.CylinderGeometry(4.5,5.5,20,7),ghostMat,side*21,e.boss?35:32,0);
        upper.rotation.z=-side*.18;
        const forearm=part(g,new THREE.CylinderGeometry(3.5,4.5,17,7),ghostMat,side*24,e.boss?18:15,1);
        forearm.rotation.z=side*.12;
        part(g,new THREE.SphereGeometry(4.5,8,6),trimMat,side*24,e.boss?9:6,2);
        if(e.boss){
          part(g,new THREE.CylinderGeometry(4,5,18,7),ghostMat,side*6,5,1);
          part(g,new THREE.BoxGeometry(10,5,14),trimMat,side*6,-6,3);
        }
      }
    }
    if(e.type==='brute')for(const side of [-1,1]){
      part(g,new THREE.SphereGeometry(10,8,7),ghostMat,side*17,42,0);
      const spike=part(g,new THREE.ConeGeometry(5,13,5),trimMat,side*17,49,4);spike.rotation.z=side*.3;
    }
    for(const side of [-1,1]){
      const hornLength=e.type==='brute'?21:15;
      const horn=part(g,new THREE.ConeGeometry(e.type==='brute'?5:3.5,hornLength,5),mat('#30283f',.75),side*(e.type==='brute'?10:8),e.type==='brute'?61:59,0);
      horn.rotation.z=side*.38;
      const arm=part(g,new THREE.CylinderGeometry(3,4,24,6),ghostMat,side*18,27,0);
      arm.rotation.z=-side*.65;
    }
    g.scale.setScalar(scale*.5);
    const bubble=new THREE.Sprite(new THREE.SpriteMaterial({map:getTauntTexture(),transparent:true,depthTest:false,depthWrite:false}));
    bubble.position.set(0,e.boss?224:164,0);bubble.scale.set(e.boss?156:130,e.boss?42:36,1);bubble.visible=false;g.add(bubble);
    e.tauntSprite=bubble;e.tauntTimer=0;e.taunted=false;
    g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
    world.add(g);e.mesh=g;
  }
  function makeGhostShroudGeometry(seed=0){
    const segments=20,rows=7,positions=[],indices=[];
    for(let row=0;row<=rows;row++){
      const t=row/rows;
      for(let i=0;i<=segments;i++){
        const a=i/segments*Math.PI*2,r=18-9*t+1.4*Math.sin(a*3+seed);
        const tornHem=2.8*Math.sin(a*4+seed)+1.5*Math.sin(a*7-seed);
        positions.push(Math.cos(a)*r,3+t*43+(row===0?tornHem:0),Math.sin(a)*r);
      }
    }
    for(let row=0;row<rows;row++)for(let i=0;i<segments;i++){
      const a=row*(segments+1)+i,b=a+segments+1;
      indices.push(a,b,a+1,b,b+1,a+1);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
  }
  function getFlameTexture(){
    if(flameTexture)return flameTexture;
    const canvas=document.createElement('canvas');canvas.width=128;canvas.height=192;
    const ctx=canvas.getContext('2d');
    const flame=ctx.createLinearGradient(0,12,0,188);
    flame.addColorStop(0,'rgba(255,38,0,0)');flame.addColorStop(.3,'rgba(255,54,8,.65)');
    flame.addColorStop(.72,'rgba(255,123,12,.95)');flame.addColorStop(1,'rgba(255,244,156,1)');
    ctx.shadowColor='#ff3b08';ctx.shadowBlur=24;ctx.fillStyle=flame;
    ctx.beginPath();ctx.moveTo(64,188);ctx.bezierCurveTo(20,157,45,136,28,108);ctx.bezierCurveTo(61,117,43,66,78,20);
    ctx.bezierCurveTo(75,63,115,73,100,112);ctx.bezierCurveTo(132,143,101,174,64,188);ctx.fill();
    ctx.shadowBlur=10;ctx.fillStyle='rgba(255,247,188,.94)';ctx.beginPath();ctx.moveTo(64,180);
    ctx.bezierCurveTo(44,150,69,131,62,103);ctx.bezierCurveTo(93,132,91,159,64,180);ctx.fill();
    flameTexture=new THREE.CanvasTexture(canvas);flameTexture.colorSpace=THREE.SRGBColorSpace;return flameTexture;
  }
  function getTauntTexture(){
    if(tauntTexture)return tauntTexture;
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='rgba(18,20,34,.94)';ctx.strokeStyle='#ff554b';ctx.lineWidth=7;
    ctx.beginPath();ctx.roundRect(8,8,496,118,28);ctx.fill();ctx.stroke();
    ctx.fillStyle='rgba(18,20,34,.94)';ctx.beginPath();ctx.moveTo(226,121);ctx.lineTo(250,153);ctx.lineTo(278,121);ctx.closePath();ctx.fill();
    ctx.font='bold 42px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#fff3ef';ctx.shadowColor='#ff3025';ctx.shadowBlur=12;ctx.fillText('Ya la cagaste',256,68);
    tauntTexture=new THREE.CanvasTexture(canvas);tauntTexture.colorSpace=THREE.SRGBColorSpace;return tauntTexture;
  }
  function makeShard(s,i){
    const g=new THREE.Group();
    const core=new THREE.Mesh(new THREE.OctahedronGeometry(13,0),mat('#ffd66f',.12,.4,'#c88427'));
    g.add(core);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(17,1.2,6,24),mat('#fff0ad',.1,.2,'#f2ce65'));
    ring.rotation.x=Math.PI/2;g.add(ring);g.scale.setScalar(.5);world.add(g);s.mesh=g;
  }
  function getPortalTexture(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    const glow=ctx.createRadialGradient(256,256,5,256,256,250);
    glow.addColorStop(0,'#080711');glow.addColorStop(.28,'#17102b');glow.addColorStop(.68,'#432477');glow.addColorStop(1,'#bd8cff');
    ctx.fillStyle=glow;ctx.fillRect(0,0,512,512);
    ctx.save();ctx.translate(256,256);ctx.strokeStyle='rgba(221,190,255,.78)';ctx.lineWidth=5;ctx.shadowColor='#b774ff';ctx.shadowBlur=18;
    for(let arm=0;arm<3;arm++){
      ctx.beginPath();
      for(let step=0;step<=220;step++){
        const t=step/220,r=12+t*220,a=t*Math.PI*4+arm*Math.PI*2/3;
        const x=Math.cos(a)*r,y=Math.sin(a)*r;
        if(step===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    ctx.restore();
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
  }
  function makePortal(){
    const g=new THREE.Group();
    const ring=new THREE.Mesh(new THREE.TorusGeometry(42,7,10,40),mat('#d6b76d',.4,.25,'#6e55c2'));g.add(ring);
    const inner=new THREE.Mesh(new THREE.CircleGeometry(35,48),new THREE.MeshBasicMaterial({map:getPortalTexture(),transparent:true,opacity:.45,side:THREE.DoubleSide,depthWrite:false}));
    inner.position.z=7;g.add(inner);
    const tunnel=[];
    for(let i=0;i<4;i++){
      const depth=5-i*3,radius=30-i*6;
      const torus=new THREE.Mesh(new THREE.TorusGeometry(radius,2.2-i*.28,8,40),new THREE.MeshBasicMaterial({color:i%2?'#a86aff':'#e2c5ff',transparent:true,opacity:.6,side:THREE.DoubleSide}));
      torus.position.z=depth;g.add(torus);tunnel.push(torus);
    }
    const core=new THREE.Mesh(new THREE.CircleGeometry(8,32),new THREE.MeshBasicMaterial({color:'#070510',side:THREE.DoubleSide}));core.position.z=-6;g.add(core);
    g.userData={vortex:inner,tunnel};world.add(g);portalMesh=g;
  }

  function buildAshWastes(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#211f27';ctx.fillRect(0,0,512,512);
    for(let i=0;i<150;i++){
      let x=Math.random()*512,y=Math.random()*512;ctx.beginPath();ctx.moveTo(x,y);
      for(let n=0;n<4;n++){x+=(Math.random()-.5)*80;y+=(Math.random()-.5)*80;ctx.lineTo(x,y)}
      ctx.strokeStyle=i%5===0?'rgba(255,99,40,.64)':'rgba(140,121,126,.2)';ctx.lineWidth=i%5===0?2:1;ctx.stroke();
    }
    const rockTexture=new THREE.CanvasTexture(canvas);rockTexture.colorSpace=THREE.SRGBColorSpace;rockTexture.magFilter=THREE.NearestFilter;rockTexture.minFilter=THREE.NearestMipmapNearestFilter;
    ashStoneMaterial=new THREE.MeshStandardMaterial({map:rockTexture,emissiveMap:rockTexture,emissive:'#d84420',emissiveIntensity:.28,roughness:.92,flatShading:true});
    const crystalMaterial=new THREE.MeshStandardMaterial({color:'#532d55',emissive:'#dc4b55',emissiveIntensity:1.15,roughness:.24,metalness:.28,flatShading:true});
    const dummy=new THREE.Object3D();
    const rocks=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),ashStoneMaterial,190);
    for(let i=0;i<190;i++){
      const side=i%2?-1:1,sx=25+Math.random()*70,sy=20+Math.random()*65,sz=24+Math.random()*80;
      dummy.position.set(side*(455+Math.random()*420),-220+sy*.5,350+Math.random()*2250);
      dummy.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);
    }
    rocks.castShadow=false;rocks.receiveShadow=false;world.add(rocks);
    const pillars=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1.35,1,7),ashStoneMaterial,58);
    for(let i=0;i<58;i++){
      const side=i%2?-1:1,height=150+Math.random()*300,radius=14+Math.random()*32;
      dummy.position.set(side*(500+Math.random()*370),-239+height/2,390+Math.random()*2170);
      dummy.rotation.set((Math.random()-.5)*.18,Math.random()*Math.PI,(Math.random()-.5)*.18);dummy.scale.set(radius,height,radius);dummy.updateMatrix();pillars.setMatrixAt(i,dummy.matrix);
    }
    pillars.castShadow=false;pillars.receiveShadow=false;world.add(pillars);
    const crystals=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),crystalMaterial,64);
    for(let i=0;i<64;i++){
      const side=i%2?-1:1,height=60+Math.random()*180;
      dummy.position.set(side*(455+Math.random()*300),-220+height/2,450+Math.random()*2000);
      dummy.rotation.set((Math.random()-.5)*.2,Math.random()*Math.PI,(Math.random()-.5)*.2);dummy.scale.set(8+Math.random()*12,height,8+Math.random()*12);dummy.updateMatrix();crystals.setMatrixAt(i,dummy.matrix);
    }
    crystals.castShadow=false;crystals.receiveShadow=false;world.add(crystals);
    const volcano=mesh(new THREE.ConeGeometry(560,900,20,5),ashStoneMaterial,0,210,2860);
    volcano.scale.z=1.18;volcano.castShadow=false;volcano.receiveShadow=false;
    const crater=mesh(new THREE.CircleGeometry(62,28),mat('#e34a1c',.28,.12,'#ff390d'),0,660,2860);
    crater.rotation.x=-Math.PI/2;crater.castShadow=false;crater.receiveShadow=false;
    for(let i=0;i<5;i++){
      const x=(i-2)*76,flow=mesh(new THREE.BoxGeometry(7,230+(i%2)*65,4),mat('#b33b22',.32,.05,'#ff491a'),x,182,2715+Math.abs(i-2)*25);
      flow.rotation.z=(i-2)*-.14;flow.castShadow=false;flow.receiveShadow=false;
    }
    const ashGeometry=new THREE.BufferGeometry(),positions=[];
    for(let i=0;i<220;i++)positions.push((Math.random()-.5)*1800,-50+Math.random()*480,360+Math.random()*2200);
    ashGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    ashParticles=new THREE.Points(ashGeometry,new THREE.PointsMaterial({color:'#ffc18b',size:2.1,transparent:true,opacity:.38,depthWrite:false,sizeAttenuation:true}));
    ashParticles.frustumCulled=false;world.add(ashParticles);
    const smokeGeometry=new THREE.BufferGeometry(),smoke=[];
    const ashGoalZ=PLATFORM_START_Z+(PLATFORM_COUNT-1)*PLATFORM_SPACING;
    for(let i=0;i<64;i++)smoke.push((Math.random()-.5)*260,520+Math.random()*410,ashGoalZ+380+Math.random()*320);
    smokeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(smoke,3));
    ashSmoke=new THREE.Points(smokeGeometry,new THREE.PointsMaterial({color:'#796b75',size:8,transparent:true,opacity:.24,depthWrite:false,sizeAttenuation:true}));
    ashSmoke.frustumCulled=false;world.add(ashSmoke);
  }

  function buildWorld(){
    clearWorld();
    windTrees.length=0;forestSoilPositions.length=0;forestAnimals.length=0;skyClouds.length=0;
    dragon=null;ashParticles=null;ashSmoke=null;ashStoneMaterial=null;
    scene.background=new THREE.Color(mission.sky);
    scene.fog=new THREE.FogExp2(mission.fog,missionIndex===5?.00078:.00055);
    hemiLight.color.set(mission.sky);hemiLight.groundColor.set(mission.ground);
    sun.color.set(missionIndex===4?'#9edcff':missionIndex===5?'#ffb16e':'#fff2ce');
    sun.intensity=missionIndex===5?2.4:3.1;
    rimLight.color.set(missionIndex===5?'#d79bff':'#a9c9ff');

    const routeStartZ=PLATFORM_START_Z,platformSpacing=PLATFORM_SPACING,routeEndZ=routeStartZ+(PLATFORM_COUNT-1)*platformSpacing;
    const routeCenterZ=(routeStartZ+routeEndZ)/2,worldDepth=routeEndZ-routeStartZ+1400,goalZ=routeEndZ;
    buildSkyClouds(routeStartZ,routeEndZ);
    box(4200,24,worldDepth,'#1c2938',0,-255,routeCenterZ);
    const lavaMaterial=new THREE.MeshStandardMaterial({color:'#b83a0d',map:getLavaTexture(),roughness:.34,metalness:.03,emissive:'#ff3908',emissiveMap:getLavaTexture(),emissiveIntensity:.78,flatShading:true});
    lavaMaterial.map.repeat.set(7,Math.max(7,worldDepth/600));
    lavaMaterial.emissiveMap.repeat.copy(lavaMaterial.map.repeat);
    lavaTimeUniform.value=0;
    lavaMaterial.onBeforeCompile=shader=>{
      shader.uniforms.uLavaTime=lavaTimeUniform;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uLavaTime;\nfloat lavaHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }');
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec2 lavaGrid=vMapUv*6.0;
        vec2 lavaCell=floor(lavaGrid);
        vec2 lavaLocal=fract(lavaGrid)-0.5;
        float lavaSeed=lavaHash(lavaCell);
        float lavaPhase=uLavaTime*(1.6+lavaSeed*1.5)+lavaSeed*6.28318;
        vec2 lavaCenter=vec2(sin(lavaPhase*.37),cos(lavaPhase*.31))*.075;
        float lavaRadius=.12+lavaSeed*.12;
        vec2 lavaDelta=abs(lavaLocal-lavaCenter);
        float lavaDistance=max(lavaDelta.x,lavaDelta.y);
        float lavaPulse=smoothstep(-.2,.65,sin(lavaPhase));
        float lavaRim=(1.0-smoothstep(lavaRadius-.035,lavaRadius+.025,lavaDistance))*lavaPulse;
        float lavaCore=(1.0-smoothstep(lavaRadius*.15,lavaRadius*.72,lavaDistance))*lavaPulse;
        float lavaHeat=clamp(lavaRim*.8+lavaCore*.55,0.0,1.0);
        float lavaFlow=.86+.14*sin(lavaGrid.x*1.7+lavaGrid.y*1.3-uLavaTime*2.2);
        diffuseColor.rgb*=lavaFlow;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0,.19,.018),lavaHeat*.9);`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n        totalEmissiveRadiance+=vec3(1.0,.12,.015)*lavaHeat*1.65;');
    };
    lavaMaterial.customProgramCacheKey=()=> 'full-surface-boiling-lava-v1';
    const lava=mesh(new THREE.PlaneGeometry(4200,worldDepth),lavaMaterial,0,LAVA_SURFACE_Y,routeCenterZ);
    lava.rotation.x=-Math.PI/2;
    createLavaFX(routeStartZ,routeEndZ);
    for(let i=0;i<24;i++){
      const pool=mesh(new THREE.CircleGeometry(24+(i%5)*8,12),mat(i%3?'#a52b0b':'#df4a0b',.36,.04,'#ff4a08'),((i*173)%1500)-750,LAVA_SURFACE_Y+1.2,routeStartZ+((i*739)%(routeEndZ-routeStartZ)));
      pool.rotation.x=-Math.PI/2;
      pool.scale.set(1.8,.55,1);
    }
    const mountainMat=mat('#3c4c5c',.94),mountainLight=mat('#4b5c68',.9);
    for(const side of [-1,1]){
      for(let i=0;i<5;i++){
        const x=side*(720+(i%2)*115),z=routeStartZ-250+i*(routeEndZ-routeStartZ+500)/4,h=220+(i%3)*75;
        const peak=mesh(new THREE.ConeGeometry(150+(i%2)*35,h,7),i%2?mountainMat:mountainLight,x,h/2-25,z);
        peak.rotation.z=side*(i%2?.08:-.06);
        peak.scale.z=1.35;
      }
    }
    if(missionIndex===5)buildAshWastes();
    const platformCount=PLATFORM_COUNT,lastPlatformIndex=platformCount-1;
    const regularWidth=Math.max(112,126-missionIndex*3),regularDepth=Math.max(108,120-missionIndex*2);
    platforms=Array.from({length:platformCount},(_,i)=>{
      if(i===0)return{x:0,z:routeStartZ,w:210,d:110,y:0};
      if(i===lastPlatformIndex)return{x:0,z:routeEndZ,w:250,d:130,y:205};
      const progress=i/lastPlatformIndex;
      const width=regularWidth,depth=regularDepth;
      const x=Math.sin(i*.72)*22,z=routeStartZ+progress*(routeEndZ-routeStartZ);
      const y=Math.max(0,Math.min(205,205*progress+Math.sin(i*.95)*12));
      return{x,z,w:(width+(i%3-1)*8)*.5,d:(depth+(i%4-1.5)*4)*.5,y};
    });
    const movingCount=missionIndex===0?0:missionIndex===1?10:10+(missionIndex-1)*4;
    const movingPlatforms=Array.from({length:movingCount},(_,i)=>Math.round((i+1)*lastPlatformIndex/(movingCount+1)));
    platforms.forEach((p,i)=>{
      p.index=i;p.baseX=p.x;p.baseY=p.y;p.baseZ=p.z;p.moveRange=28+missionIndex*3;p.crumble=movingPlatforms.includes(i)&&(missionIndex===1||missionIndex===2);
      p.moveSpeed=.45+missionIndex*.14;p.movePhase=i*1.17;p.moveTime=0;p.dx=0;p.dy=0;p.dz=0;
      p.enabled=true;p.crumbleTime=0;p.fallSpeed=0;p.respawnTimer=0;
    });
    for(let i=0;i<platforms.length;i++){
      const p=platforms[i];
      const firstPlatformChild=world.children.length;
      platformRockGeometry ??= new THREE.BoxGeometry(1,1,1);
      const rock=mesh(platformRockGeometry,mat('#384553',.93),p.x,p.y-18,p.z);
      rock.scale.set(p.w*.55,38,p.d*.55);
      const detailed=i===0||i===platforms.length-1||i%8===0;
      if(missionIndex===5){
        mesh(getBlockGeometry(p.w,14,p.d),ashStoneMaterial,p.x,p.y+4,p.z);
        mesh(getBlockGeometry(p.w-12,5,p.d-12),ashStoneMaterial,p.x,p.y+13,p.z);
      }else{
        box(p.w,14,p.d,'#3e4b59',p.x,p.y+4,p.z);
        const topColor=p.crumble?(missionIndex===1?'#b28b55':'#65799c'):missionIndex<2?mission.ground:mission.stone;
        box(p.w-12,5,p.d-12,topColor,p.x,p.y+13,p.z);
      }
      if(detailed){
        box(p.w-18,2,5,'#c0a16c',p.x,p.y+16,p.z-p.d/2+8);
        box(p.w-18,2,5,'#c0a16c',p.x,p.y+16,p.z+p.d/2-8);
        for(const side of [-1,1])box(5,2,p.d-20,'#87928e',p.x+side*(p.w/2-8),p.y+16,p.z);
        const tileColumns=Math.max(2,Math.floor(p.w/110));
        for(let column=1;column<tileColumns;column++)box(2,1,p.d-32,'#71808a',p.x-p.w/2+(p.w/tileColumns)*column,p.y+16,p.z);
        for(let row=1;row<3;row++)box(p.w-32,1,2,'#71808a',p.x,p.y+16,p.z-p.d/2+(p.d/3)*row);
      }
      if(i===0){
        const logoSize=Math.min(p.w,p.d)*.72;
        const logo=new THREE.Mesh(new THREE.PlaneGeometry(logoSize,logoSize),getPlatformLogoMaterial());
        logo.rotation.x=-Math.PI/2;logo.position.set(p.x,p.y+15.56,p.z);logo.renderOrder=4;world.add(logo);
      }
      if(detailed&&i>0&&i<platforms.length-1){
        const spikeCount=p.w>240?4:3;
        for(let j=0;j<spikeCount;j++){
          const x=p.x+(j-(spikeCount-1)/2)*(p.w*.22);
          const spike=mesh(new THREE.ConeGeometry(13,34,5),mat('#465363',.92),x,p.y-56,p.z+(j%2?18:-18));
          spike.rotation.x=Math.PI;
        }
      }
      if(detailed&&i>0&&i%2===0){
        const tx=p.x-p.w*.34,tz=p.z-p.d*.24;
        cylinder(3,4,22,6,'#4a3b3c',tx,p.y+27,tz);
        const flame=mesh(new THREE.IcosahedronGeometry(5,1),mat('#ffd27a',.25,.1,'#ff9b43'),tx,p.y+42,tz);
        flame.scale.set(.8,1.5,.8);
      }
      const platformObjects=world.children.slice(firstPlatformChild);
      const platformGroup=new THREE.Group();platformGroup.name='platform-'+i;world.add(platformGroup);
      platformObjects.forEach(object=>platformGroup.add(object));
      p.group=platformGroup;
    }
    checkpointFlag=null;
    makeCheckpointFlag(platforms[CHECKPOINT_PLATFORM_INDEX]);
    if(missionIndex!==5)for(const side of [-1,1]){
      for(let i=0;i<7;i++)makeTree(side*(490+(i%2)*35),680+i*((routeEndZ-800)/6),.88+(i%3)*.1,(i+side+3)%3,true);
    }
    for(let i=0;i<60;i++){
      const side=i%2===0?-1:1;
      const z=routeStartZ+170+(routeEndZ-routeStartZ-340)*i/59;
      const x=side*(250+(i%5)*48);
      makeTree(x,z,.68+(i%4)*.07,i%3,true);
    }
    for(let i=0;i<12;i++){
      const side=i%2===0?-1:1;
      const z=routeStartZ+430+(routeEndZ-routeStartZ-860)*i/11;
      makeForestAnimal(side*(205+(i%3)*54),z,i%3,.85+(i%2)*.12);
    }
    buildForestSoil();
    function tower(x,z,height){
      if(missionIndex===5){
        const pillar=mesh(new THREE.CylinderGeometry(46,72,height,7),mat('#332c36',.94,.14),x,height/2-20,z);
        pillar.castShadow=false;
        const crown=mesh(new THREE.ConeGeometry(58,62,7),mat('#542f50',.3,.2,'#bd3940'),x,height+10,z);
        crown.castShadow=false;
        for(const side of [-1,0,1]){
          const crack=mesh(new THREE.BoxGeometry(4,height*.56,3),mat('#8a301d',.42,.08,'#ff4b1c'),x+side*18,height*.42,z-64);
          crack.castShadow=false;
        }
        return;
      }
      if(missionIndex===2){
        const width=92,top=height-12;
        castleBlock(width,height,width,x,height/2-12,z);
        castleBlock(width+18,15,width+18,x,top-8,z);
        for(let side=-1;side<=1;side+=2){
          castleBlock(15,30,18,x+side*22,top-30,z-width/2-1);
          castleBlock(12,46,12,x+side*35,32,z-width/2-8);
          castleBlock(18,22,18,x+side*width/2,top+7,z);
          castleBlock(18,22,18,x,top+7,z+side*width/2);
        }
        for(let level=0;level<3;level++){
          const slit=mesh(new THREE.BoxGeometry(9,30,2),mat('#242c31',.95),x,42+level*65,z-width/2-1.3);
          slit.castShadow=false;
        }
        castleBlock(108,8,108,x,top-18,z);
        for(let a=0;a<8;a++){
          const angle=a*Math.PI/4;
          castleBlock(20,22,20,x+Math.cos(angle)*46,top+3,z+Math.sin(angle)*46);
        }
        const banner=mesh(new THREE.PlaneGeometry(30,50),new THREE.MeshStandardMaterial({color:'#8a2634',side:THREE.DoubleSide,roughness:.8}),x+26,top-48,z-width/2-4);
        banner.rotation.y=Math.PI;
        return;
      }
      cylinder(47,58,height,8,'#465462',x,height/2-20,z);
      cylinder(55,48,10,8,'#71808a',x,height-25,z);
      for(let j=0;j<8;j++){
        const angle=j*Math.PI/4;
        box(16,18,15,'#697883',x+Math.cos(angle)*42,height-12,z+Math.sin(angle)*42);
      }
      const roof=mesh(new THREE.ConeGeometry(49,62,8),mat('#394653',.8),x,height+27,z);
      roof.rotation.y=Math.PI/8;
      box(7,40,2,'#9b4650',x+18,height-49,z-51);
      const pennant=mesh(new THREE.ConeGeometry(6,14,3),mat('#d87666',.7),x+18,height-76,z-51);
      pennant.rotation.z=-Math.PI/2;
      box(8,28,3,'#293748',x,height*.45,z-56);
      box(4,19,3,'#d7ad70',x,height*.45,z-58);
    }
    tower(-560,routeStartZ+600,245);tower(560,routeStartZ+2100,300);tower(-570,routeStartZ+3900,260);tower(570,routeStartZ+5600,315);
    const gateZ=goalZ+200,keepZ=goalZ+355;
    if(missionIndex===2){
      // A fortified gatehouse frames the final approach; the center stays open for gameplay.
      castleBlock(250,145,48,-245,72,gateZ);castleBlock(250,145,48,245,72,gateZ);
      castleBlock(260,34,54,0,177,gateZ);
      castleBlock(530,26,72,0,151,gateZ-40);
      for(let x=-360;x<=360;x+=36)castleBlock(22,24,34,x,205,gateZ);
      for(const x of [-122,122])for(let y=24;y<145;y+=24)castleBlock(8,5,53,x,y,gateZ-26);
      // Central keep behind the gate, with a steep slate roof and narrow lit windows.
      castleBlock(210,190,135,0,105,keepZ);
      castleBlock(236,18,158,0,202,keepZ);
      for(const x of [-83,-28,28,83])castleBlock(16,22,18,x,217,keepZ);
      const keepRoof=mesh(new THREE.ConeGeometry(143,115,4),mat('#343a43',.86),0,264,keepZ);keepRoof.rotation.y=Math.PI/4;
      castleBlock(245,20,18,0,208,keepZ-75);castleBlock(245,20,18,0,208,keepZ+75);
      for(const side of [-1,1])castleBlock(18,30,22,side*105,211,keepZ);
      dragon=makeDragon();dragon.mesh.position.z=keepZ+100;
    }else if(missionIndex===5){
      box(70,185,46,-145,92,gateZ);box(70,185,46,145,92,gateZ);
      box(360,38,54,0,193,gateZ);
      for(const x of [-145,145]){
        const beacon=mesh(new THREE.ConeGeometry(34,78,6),mat('#642f4c',.28,.2,'#e3424a'),x,224,gateZ);
        beacon.castShadow=false;
      }
      const lintel=mesh(new THREE.BoxGeometry(250,7,4),mat('#f26a34',.3,.05,'#ff4a19'),0,170,gateZ-28);lintel.castShadow=false;
      box(250,12,54,0,24,gateZ);
    }else{
      box(250,138,28,'#4d5c68',-245,69,gateZ);box(250,138,28,'#4d5c68',245,69,gateZ);
      box(260,30,34,'#596b76',0,153,gateZ);
      for(let x=-360;x<=360;x+=36)box(22,22,30,'#71808a',x,181,gateZ);
    }
    enemies.forEach(e=>{
      e.platform=platforms[e.platformIndex];
      // Place the robe's lowest point on the tiled platform surface.
      e.x=e.platform.x;e.z=e.platform.z;e.y=e.platform.y+16+(e.boss ? 1.45 : 1);
    });
    makeHero();
    shards.forEach((s,i)=>{
      s.platform=platforms[s.platformIndex];
      s.x=s.platform.x;s.z=s.platform.z;
      makeShard(s,i);
    });
    enemies.forEach((e,i)=>makeEnemy(e,i));
    makePortal();
  }

  function resetMission(){
    clearRemotePlayers();
    mission=missions[missionIndex];done=false;score=0;shake=0;
    checkpointReached=false;checkpointFlag=null;
    for(const key of Object.keys(keys))keys[key]=false;
    jumpQueued=false;
    hero={x:0,z:520,y:16,vx:0,vz:0,vy:0,hp:10,invuln:0,power:0,powerCooldown:0,attackCooldown:0,attackTimer:0,attackResolved:false,onGround:true,platformIndex:0,coyote:8,jumpBuffer:0,land:0,facing:0};
    platforms=[];
    const shardPlatforms=[7,15,23,31,39];
    shards=shardPlatforms.map(platformIndex=>({platformIndex,x:0,z:0,taken:false}));
    const enemyPlatforms=[5,11,19,27,35,43,45,47];
    const enemyTypes=['wisp','wisp','stalker','brute','stalker','brute','boss','stalker'];
    const enemyCount=3+missionIndex;
    enemies=enemyPlatforms.slice(0,enemyCount).map((platformIndex,i)=>{
      const type=missionIndex===1?'warrior':enemyTypes[i],boss=type==='boss';
      const hp=boss?8+missionIndex*2:type==='brute'?5+missionIndex:type==='stalker'||type==='warrior'?3+Math.floor(missionIndex/2):2+Math.floor(missionIndex/2);
      return{platformIndex,type,x:0,z:0,y:0,w:28,h:48,vx:0,vz:0,hp,boss,alive:true,dashCooldown:Math.max(30,75+i*12-missionIndex*7),dashTimer:0,driftPhase:i*1.83};
    });
    buildWorld();
    ui.count.textContent='0';showLives(hero.hp);ui.power.textContent='LISTO';if(ui.score)ui.score.textContent='0000';
    ui.weapon.textContent=mission.weapon;ui.attackHint.textContent='Clic / Z / J · atacar';
    ui.objective.textContent='Fragmentos 0/5 · Enemigos opcionales';
  }

  function updateMenu(){
    mission=missions[missionIndex];
    ui.chapter.textContent='CAMPAÑA · MISIÓN '+(missionIndex+1)+' DE '+missions.length;
    ui.era.textContent=mission.year;ui.weapon.textContent=mission.weapon;
    ui.introKicker.textContent='MISIÓN '+(missionIndex+1)+' DE '+missions.length+' · '+mission.era;
    ui.introTitle.innerHTML=mission.title+'<br><em>'+mission.year+'</em>';
    ui.introText.textContent=mission.story+' Tu misión es reparar el puente que conecta las cinco eras: reúne los 5 fragmentos y cruza el portal para avanzar. No es necesario derrotar a todos los enemigos.';
    document.querySelector('.intro #startButton').innerHTML=(missionIndex?'Continuar viaje':'Comenzar campaña')+' <span>→</span>';
  }
  function popup(text){
    ui.message.textContent=text;ui.message.classList.add('show');
    clearTimeout(popup.timer);popup.timer=setTimeout(()=>ui.message.classList.remove('show'),1400);
  }
  function showLives(count){
    ui.hearts.textContent='Vidas: '+Math.max(0,count);
    ui.hearts.setAttribute('aria-label',count+' vidas');
  }
  function defeatEnemy(e,points,message){
    if(!e.alive)return;
    e.alive=false;
    e.mesh.visible=false;
    playSfx('enemyDeath',(e.x-hero.x)/180);
    score+=points;
    popup(message);
  }
  function attack(){
    if(hero.attackCooldown>0)return;
    hero.attackCooldown=24;hero.attackTimer=20;hero.attackResolved=false;
    playSfx('sword',Math.sin(hero.facing)*.18);
    hero.vx+=Math.sin(hero.facing)*1.15;hero.vz+=Math.cos(hero.facing)*1.15;
  }
  function resolveSwordHit(){
    if(hero.attackResolved)return;
    hero.attackResolved=true;
    let hit=false;
    for(const e of enemies){
      if(!e.alive)continue;
      const dx=e.x-hero.x,dz=e.z-hero.z,d=Math.hypot(dx,dz);
      const angle=Math.atan2(dx,dz),difference=Math.atan2(Math.sin(angle-hero.facing),Math.cos(angle-hero.facing));
      if(d<100&&Math.abs(difference)<1.15){e.hp=0;hit=true;defeatEnemy(e,e.boss?500:100,e.boss?'Guardian derrotado':'Enemigo derrotado');shake=.18}
    }
    if(hit)playSfx('swordImpact');
    if(!hit)popup('Golpe al vacio');
  }
  function castPower(){
    if(hero.powerCooldown>0)return;
    playSfx('power');
    hero.power=28;hero.powerCooldown=220;
    let hit=false;
    for(const e of enemies){
      if(e.alive&&Math.hypot(hero.x-e.x,hero.z-e.z)<180){e.hp-=2;hit=true;if(e.hp<=0)defeatEnemy(e,e.boss?500:150,e.boss?'Guardián disipado':'Fantasma disipado')}
    }
    popup(hit?'Pulso de Atenea':'Pulso activado');
  }

  function findGround(){
    let ground=null;
    platforms.forEach((p,index)=>{
      if(p.enabled&&Math.abs(hero.x-p.x)<p.w/2&&Math.abs(hero.z-p.z)<p.d/2&&hero.y>=p.y-5&&(!ground||p.y+16>ground.y))ground={y:p.y+16,index};
    });
    return ground;
  }
  function advancePlatforms(dt){
    const f=Math.min(dt/16.67,2);
    for(const p of platforms){
      const oldX=p.x,oldY=p.y,oldZ=p.z;
      if(p.respawnTimer>0){
        p.respawnTimer=Math.max(0,p.respawnTimer-dt);
        if(p.respawnTimer===0){p.enabled=true;p.group.visible=true;p.x=p.baseX;p.y=p.baseY;p.moveTime=0;p.fallSpeed=0;p.falling=false;p.crumbleTime=0}
      }
      if(p.enabled&&p.moveRange){
        p.moveTime+=dt/1000*p.moveSpeed;
        p.x=p.baseX+Math.sin(p.moveTime+p.movePhase)*p.moveRange;
        p.z=p.baseZ;
      }
      if(p.crumble&&p.enabled){
        const occupied=hero.onGround&&hero.platformIndex===p.index;
        if(!p.falling)p.crumbleTime=occupied?p.crumbleTime+dt:0;
        if(p.crumbleTime>=1000)p.falling=true;
        if(p.falling){p.fallSpeed+=.018*f;p.y-=p.fallSpeed*f;}
        if(p.y<LAVA_SURFACE_Y-30){p.enabled=false;p.group.visible=false;p.respawnTimer=2600;}
      }
      if(p.enabled){
        const warning=p.crumbleTime>500&&!p.falling?Math.sin(p.crumbleTime*.04)*(p.crumbleTime-500)/500*3:0;
        p.group.position.set(p.x-p.baseX+warning,p.y-p.baseY,p.z-p.baseZ);
      }
      p.dx=p.x-oldX;p.dy=p.y-oldY;p.dz=p.z-oldZ;
    }
  }
  function approach(value,target,amount){
    return value<target?Math.min(value+amount,target):Math.max(value-amount,target);
  }
  function update(dt){
    runElapsedMs+=dt;if(ui.timer)ui.timer.textContent=formatRunTime(runElapsedMs);
    const f=Math.min(dt/16.67,2);
    advancePlatforms(dt);
    if(hero.onGround&&hero.platformIndex!==null){
      const support=platforms[hero.platformIndex];hero.x+=support.dx;hero.z+=support.dz;
      hero.y+=support.dy;
    }
    for(const e of enemies)if(e.alive){e.x+=e.platform.dx;e.y+=e.platform.dy;e.z+=e.platform.dz}
    for(const s of shards)if(!s.taken&&s.platform){s.x+=s.platform.dx;s.z+=s.platform.dz}
    hero.invuln=Math.max(0,hero.invuln-f);hero.power=Math.max(0,hero.power-f);
    hero.powerCooldown=Math.max(0,hero.powerCooldown-f);hero.attackCooldown=Math.max(0,hero.attackCooldown-f);hero.attackTimer=Math.max(0,hero.attackTimer-f);
    hero.land=Math.max(0,hero.land-f*.12);
    let dx=(keys.left?1:0)-(keys.right?1:0),dz=(keys.forward?1:0)-(keys.back?1:0);
    const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
    if(dx||dz)hero.facing=Math.atan2(dx,dz);
    const speed=keys.power?3.2:keys.sprint?5.6:4.2;
    const acceleration=hero.onGround ? (keys.sprint?.82:.62) : .36,braking=hero.onGround ? .48 : .075;
    hero.vx=approach(hero.vx,dx*speed,(dx?acceleration:braking)*f);
    hero.vz=approach(hero.vz,dz*speed,(dz?acceleration:braking)*f);
    hero.x+=hero.vx*f;hero.z+=hero.vz*f;
    hero.x=Math.max(-900,Math.min(900,hero.x));hero.z=Math.max(380,Math.min((platforms.at(-1)?.z??PLATFORM_START_Z)+350,hero.z));
    if(jumpQueued)hero.jumpBuffer=8;
    else hero.jumpBuffer=Math.max(0,hero.jumpBuffer-f);
    jumpQueued=false;
    hero.coyote=hero.onGround?8:Math.max(0,hero.coyote-f);
    if(hero.jumpBuffer>0&&hero.coyote>0){
      hero.vy=9.8;hero.onGround=false;hero.coyote=0;hero.jumpBuffer=0;playSfx('jump');
    }
    const gravity=keys.jump&&hero.vy>0?.31:.48;
    hero.vy=Math.max(-16,hero.vy-gravity*f);hero.y+=hero.vy*f;
    const ground=findGround();
    if(ground!==null&&hero.vy<=0&&hero.y<=ground.y){
      const impact=Math.abs(hero.vy);
      hero.y=ground.y;hero.vy=0;hero.onGround=true;hero.platformIndex=ground.index;
      if(ground.index===CHECKPOINT_PLATFORM_INDEX&&!checkpointReached){checkpointReached=true;popup('Checkpoint activado');playSfx('land')}
      if(impact>3){hero.land=Math.min(1,impact/12);playSfx('land')}
    }else{hero.onGround=false;hero.platformIndex=null}
    if(hero.y<=LAVA_SURFACE_Y+16){
      hero.hp--;
      const respawnIndex=checkpointReached?CHECKPOINT_PLATFORM_INDEX:0;
      const respawnPlatform=platforms[respawnIndex];
      hero.x=respawnPlatform?.x??0;hero.z=respawnPlatform?.z??PLATFORM_START_Z;hero.y=(respawnPlatform?.y??0)+16;hero.vx=0;hero.vz=0;hero.vy=0;
      playSfx(hero.hp<=0?'death':'damage');
      hero.onGround=true;hero.platformIndex=respawnIndex;hero.coyote=8;hero.jumpBuffer=0;hero.invuln=90;hero.land=0;shake=.65;popup(checkpointReached?'¡Caíste! Regresas al checkpoint':'¡Caíste en la lava!');
      if(hero.hp<=0){running=false;ui.gameOver.hidden=false;saveRunRecord(false)}
    }
    if(keys.attack)attack();
    if(hero.attackTimer>0&&hero.attackTimer<=12&&!hero.attackResolved)resolveSwordHit();
    if(keys.power)castPower();
    for(const e of enemies){
      if(!e.alive)continue;
      const dxh=hero.x-e.x,dzh=hero.z-e.z,dist=Math.hypot(dxh,dzh);
      if(e.tauntTimer>0){
        e.tauntTimer=Math.max(0,e.tauntTimer-dt/1000);
        if(e.tauntTimer===0)e.tauntSprite.visible=false;
      }
      if(dist<220&&!e.taunted){e.taunted=true;e.tauntTimer=2.2;e.tauntSprite.visible=true;popup('Ya la cagaste');}
      e.dashCooldown=Math.max(0,e.dashCooldown-f);
      e.dashTimer=Math.max(0,e.dashTimer-f);
      if(e.type==='stalker'&&dist<190+missionIndex*15&&e.dashCooldown<=0){e.dashTimer=13;e.dashCooldown=Math.max(55,105-missionIndex*9);}
      const chaseRange=(e.type==='wisp'?350:300)+missionIndex*22;
      const chaseSpeed=e.dashTimer>0 ? 3.15+missionIndex*.18 : e.type==='wisp' ? 2.15+missionIndex*.12 : e.type==='brute' ? .82+missionIndex*.1 : e.boss ? 1.55+missionIndex*.16 : 1.5+missionIndex*.12;
      const speed=dist>0&&dist<chaseRange?chaseSpeed:0;
      e.driftPhase+=f*.045;
      const strafe=e.type==='wisp'&&speed?Math.sin(e.driftPhase)*.82:0;
      const targetX=dist>0?dxh/dist*speed+dzh/dist*strafe:0;
      const targetZ=dist>0?dzh/dist*speed-dxh/dist*strafe:0;
      const acceleration=e.dashTimer>0 ? .3 : speed ? .19 : .1;
      e.vx=approach(e.vx,targetX,acceleration*f);
      e.vz=approach(e.vz,targetZ,acceleration*f);
      e.x=Math.max(e.platform.x-e.platform.w/2+18,Math.min(e.platform.x+e.platform.w/2-18,e.x+e.vx*f));
      e.z=Math.max(e.platform.z-e.platform.d/2+18,Math.min(e.platform.z+e.platform.d/2-18,e.z+e.vz*f));
      e.mesh.position.set(e.x,e.y||16,e.z);
      if(dist<35&&hero.invuln<=0){hero.hp--;hero.invuln=90;shake=.35;popup('Impacto de sombra');playSfx(hero.hp<=0?'death':'damage',dxh/150);if(hero.hp<=0){running=false;ui.gameOver.hidden=false;saveRunRecord(false)}}
    }
    for(const s of shards){
      if(!s.taken&&Math.hypot(hero.x-s.x,hero.z-s.z)<36){s.taken=true;s.mesh.visible=false;ui.count.textContent=String(Number(ui.count.textContent)+1);score+=250;popup('Fragmento recuperado');playSfx('collect')}
    }
    ui.objective.textContent='Fragmentos '+shards.filter(s=>s.taken).length+'/5 · Enemigos opcionales';
    if(shards.every(s=>s.taken))ui.objective.textContent='Portal abierto - entra para continuar';
    if(missionIndex===1){
      const taken=shards.filter(s=>s.taken).length;
      ui.objective.textContent=taken===5?'Portal abierto - entra para continuar':'Fragmentos '+taken+'/5 · Enemigos opcionales';
    }
    if(missionIndex===1||missionIndex===2){
      const standingPlatform=hero.platformIndex!==null?platforms[hero.platformIndex]:null;
      if(standingPlatform?.moveRange&&standingPlatform.crumbleTime>0){
        const seconds=Math.max(0,1-standingPlatform.crumbleTime/1000);
        ui.objective.textContent='Plataforma cae en '+seconds.toFixed(1)+' s';
      }
    }
    if(ui.score)ui.score.textContent=String(score).padStart(4,'0');
    ui.power.textContent=hero.powerCooldown>0?Math.ceil(hero.powerCooldown/60)+' s':'LISTO';
    showLives(hero.hp);

    const portalOpen=shards.every(s=>s.taken);
    const exitPlatform=platforms[platforms.length-1];
    const portalDistance=portalMesh?Math.hypot(hero.x-portalMesh.position.x,hero.z-portalMesh.position.z):Infinity;
    if(portalOpen&&exitPlatform&&portalDistance<58&&Math.abs(hero.y-(exitPlatform.y+16))<82&&!done)finishMission();
  }

  function finishMission(){
    done=true;running=false;ui.finish.hidden=false;playSfx('power');
    campaignScore+=score;
    saveRunRecord(false);
    const next=missionIndex+1;
    if(next<missions.length){
      ui.finishKicker.textContent='MISIÓN '+(missionIndex+1)+' COMPLETADA';
      ui.finishTitle.textContent=mission.title+' superada';
      ui.finishText.textContent='Puntuación '+String(score).padStart(4,'0')+'. Siguiente: '+missions[next].era+'.';
      ui.nextButton.textContent='Viajar a '+missions[next].year+' →';
      try{localStorage.setItem('puente.mission.unlocked',String(next))}catch{}
    }else{
      saveRunRecord(true);
      ui.finishKicker.textContent='CAMPAÑA COMPLETADA';
      ui.finishTitle.textContent='El puente está a salvo';
      ui.finishText.textContent='Puntuación de campaña '+String(campaignScore).padStart(4,'0')+'.';
      ui.nextButton.textContent='Volver al inicio';
      try{localStorage.setItem('puente.mission.unlocked','0')}catch{}
    }
  }

  function render(time,dt=16.67){
    lavaTimeUniform.value=time*.001;
    if(lavaTexture){lavaTexture.offset.x=(time*.000018)%1;lavaTexture.offset.y=(time*.000026)%1}
    updateLavaFX(time);
    for(const cloud of skyClouds){
      const drift=time*.00011+cloud.phase;
      cloud.group.position.x=cloud.x+Math.sin(drift)*22;
      cloud.group.position.y=cloud.y+Math.sin(drift*.7)*5;
      cloud.group.rotation.y=Math.sin(drift*.45)*.025*cloud.side;
    }
    for(const tree of windTrees){
      const phase=time*.00072+tree.userData.windPhase;
      const gust=.65+.35*Math.sin(time*.00024-tree.userData.windPhase*.22);
      tree.rotation.z=Math.sin(phase)*tree.userData.windStrength*gust;
      tree.rotation.x=Math.sin(phase*.78+1.1)*tree.userData.windStrength*.32*gust;
    }
    for(const animal of forestAnimals){
      const motion=time*.0018+animal.phase;
      animal.group.position.x=animal.x+Math.sin(motion*.55)*2.5;
      animal.group.position.y=20+Math.max(0,Math.sin(motion))*1.2;
      animal.group.rotation.y=Math.sin(motion*.42)*.12;
      animal.head.rotation.x=Math.sin(motion*.7)*.08;
      animal.legs.forEach((leg,index)=>{leg.rotation.x=Math.sin(motion*2+(index%2)*Math.PI)*.14});
    }
    if(ashParticles){ashParticles.rotation.y=Math.sin(time*.00018)*.025;ashParticles.position.y=Math.sin(time*.0007)*3}
    if(ashSmoke){ashSmoke.position.y=Math.sin(time*.00045)*9;ashSmoke.rotation.y=Math.sin(time*.00015)*.018}
    if(dragon){
      if(!paused)dragon.elapsed+=dt;
      const phase=(dragon.elapsed%14000)/1000,body=dragon.mesh;
      const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
      const rise=smooth((phase-2.0)/1.6),retreat=smooth((phase-7.2)/1.55);
      body.visible=phase>1.85&&phase<9.05;
      body.position.y=-150+rise*380-retreat*380;
      body.rotation.z=phase>3.8&&phase<7.2?Math.sin(time*.013)*.025:0;
      for(const side of [-1,1]){const wing=body.userData['wing'+side];if(wing)wing.rotation.z=Math.sin(time*.012+side)*.12;}
      const breathing=phase>4.0&&phase<7.15;
      const fire=body.userData.fire;
      const fireStartZ=body.position.z-117,fireLength=(fire.length-1)*60;
      fire.forEach((flame,i)=>{
        flame.visible=breathing;
        const progress=i/(fire.length-1);
        // The stream follows one fixed, straight lane so the player can dodge sideways or jump.
        flame.position.set(0,151-331*progress,-117-i*60);
        if(breathing){const flicker=.86+Math.sin(time*.035+i*1.7)*.14;flame.scale.set(34*flicker,62*(1+Math.sin(time*.03+i)*.08),1);flame.material.opacity=.78+Math.sin(time*.04+i)*.16;}
      });
      if(phase<.2)dragon.hit=false;
      const laneProgress=Math.max(0,Math.min(1,(fireStartZ-hero.z)/fireLength));
      const fireHeight=body.position.y+151-331*laneProgress;
      const playerCenter=hero.y+45;
      if(breathing&&!dragon.hit&&hero.invuln<=0&&hero.z<=fireStartZ&&hero.z>=fireStartZ-fireLength&&Math.abs(hero.x-body.position.x)<38&&Math.abs(playerCenter-fireHeight)<70){
        dragon.hit=true;hero.hp--;hero.invuln=90;shake=.5;popup('Aliento de dragon!');playSfx(hero.hp<=0?'death':'damage',(hero.x-body.position.x)/100);
        if(hero.hp<=0){running=false;ui.gameOver.hidden=false;saveRunRecord(false)}
      }
    }
    if(heroMesh){
      // hero.y is the foot contact height returned by findGround().
      heroMesh.position.set(hero.x,hero.y,hero.z);
      if(hero.vx||hero.vz)heroMesh.rotation.y=Math.atan2(hero.vx,hero.vz);
      const gait=Math.sin(time*.008),pace=Math.min(1,Math.hypot(hero.vx,hero.vz)/4.2),airborne=!hero.onGround;
      const attackProgress=hero.attackTimer>0?1-hero.attackTimer/20:0;
      const strike=hero.attackTimer>0?Math.sin(attackProgress*Math.PI):0;
      if(heroParts){
        heroParts.leftLeg.rotation.x=airborne ? -.18 : gait*.48*pace-strike*.12;
        heroParts.rightLeg.rotation.x=airborne ? .24 : -gait*.48*pace+strike*.12;
        heroParts.leftArm.rotation.x=airborne ? -.42 : -gait*.2*pace;
        heroParts.leftArm.rotation.z=-strike*.18;
        if(hero.attackTimer>0){
          if(attackProgress<.3){
            const windup=attackProgress/.3,eased=windup*windup*(3-2*windup);
            heroParts.rightArm.rotation.x=-.25-.95*eased;heroParts.rightArm.rotation.z=-.72*eased;
          }else{
            const cut=(attackProgress-.3)/.7,eased=cut*cut*(3-2*cut);
            heroParts.rightArm.rotation.x=-1.2+1.8*eased;heroParts.rightArm.rotation.z=-.72+1.55*eased;
          }
        }else{
          heroParts.rightArm.rotation.x=airborne ? -.32 : gait*.2*pace;
          heroParts.rightArm.rotation.z=0;
        }
        heroParts.cape.rotation.x=.08+Math.sin(time*.009)*.05+Math.max(0,hero.vz)*.025;
        heroParts.cape.rotation.z=Math.sin(time*.007)*.035;
      }
      heroMesh.rotation.x=hero.vz*.012+(airborne?hero.vy*.01:0)-strike*.08;
      heroMesh.rotation.z=-hero.vx*.018+strike*.035;
      const squash=hero.land*.08;
      const pulse=hero.power>0?1+Math.sin(time*.02)*.025:1;
      heroMesh.scale.setScalar(heroParts?(1.1-squash*.25)*pulse:(1-squash*.25)*pulse);
    }
    multiplayer.sendState({mission:missionIndex,x:hero.x,y:hero.y,z:hero.z,facing:hero.facing});
    for(const avatar of remotePlayers.values())if(avatar.goal){const smoothing=1-Math.exp(-Math.min(dt,80)*.018);avatar.group.position.x+=(avatar.goal.x-avatar.group.position.x)*smoothing;avatar.group.position.y+=(avatar.goal.y-avatar.group.position.y)*smoothing;avatar.group.position.z+=(avatar.goal.z-avatar.group.position.z)*smoothing;avatar.group.rotation.y=avatar.goal.facing||0;if(avatar.isSpeaking){const pulse=1+Math.sin(performance.now()*.012)*.17;avatar.speakingRing.scale.set(pulse,1,pulse)}}
    updateHeroAnimation(dt,time);
    shards.forEach(s=>{if(s.mesh&&!s.taken){const height=(s.platform?.y??25)+45;s.mesh.position.set(s.x,height+Math.sin(time*.003+s.x)*5,s.z);s.mesh.rotation.y=time*.002}});
    const exitPlatform=platforms[platforms.length-1];
    portalMesh?.position.set(exitPlatform?.x??0,(exitPlatform?.y??205)+18,exitPlatform?.z??1960);
    if(portalMesh){
      const open=shards.every(s=>s.taken);
      portalMesh.children[0].material.emissiveIntensity=open?3:0.8;
      portalMesh.userData.vortex.material.opacity=open?.96:.38;
      portalMesh.userData.vortex.rotation.z=time*.00045;
      portalMesh.userData.tunnel.forEach((ring,index)=>{ring.rotation.z=-time*.00045*(index%2?1:-1);ring.material.opacity=open?.72:.24});
    }
    const target=new THREE.Vector3(hero.x,hero.y+45,hero.z);
    const desired=new THREE.Vector3(hero.x,hero.y+160,hero.z-340);
    if(shake>0){desired.x+=(Math.random()-.5)*shake*20;desired.y+=(Math.random()-.5)*shake*12;shake-=.02}
    const follow=1-Math.exp(-.008*Math.max(1,dt));
    camera.position.lerp(desired,follow);camera.lookAt(target);
    sun.position.set(hero.x-360,hero.y+620,hero.z+180);sun.target.position.set(hero.x,hero.y,hero.z);
    sun.target.updateMatrixWorld();sun.updateMatrixWorld();
    lavaGlow.position.set(hero.x*.55,LAVA_SURFACE_Y+58,hero.z);
    enemies.forEach((enemy,index)=>{
      if(enemy.alive&&enemy.mesh){
        const floatRange=enemy.type==='wisp' ? 5 : enemy.type==='brute' ? .7 : 2.2;
        enemy.mesh.position.y=(enemy.y||16)+Math.sin(time*.003+index)*floatRange;
        enemy.mesh.rotation.y=Math.sin(time*.0015+index)*.08;
        enemy.mesh.rotation.z=Math.sin(time*.004+index*1.3)*(enemy.type==='wisp' ? .14 : enemy.type==='stalker' ? .075 : .025);
        enemy.fireEyes?.forEach((eye,eyeIndex)=>{
          const flicker=1+Math.sin(time*.035+index*2.1+eyeIndex*1.7)*.16;
          eye.scale.set((enemy.boss?8:7)*flicker,(enemy.boss?17:15)*(1+Math.sin(time*.027+eyeIndex)*.1),1);
          eye.material.opacity=.82+Math.sin(time*.04+index+eyeIndex)*.15;
        });
      }
    });
    renderer.render(scene,camera);
  }

  function loop(time){
    if(!running)return;
    const dt=Math.max(0,time-last);
    if(!paused)update(dt);
    fpsFrames++;
    if(time-fpsWindowStart>=500){
      const currentFPS=Math.round(fpsFrames*1000/(time-fpsWindowStart));
      if(ui.fps)ui.fps.textContent='FPS '+currentFPS;
      if(currentFPS<118&&renderScale>.72){renderScale=Math.max(.72,renderScale-.08);resize()}
      else if(currentFPS>124&&renderScale<1){renderScale=Math.min(1,renderScale+.04);resize()}
      fpsFrames=0;fpsWindowStart=time;
    }
    last=time;render(time,dt);requestAnimationFrame(loop);
  }
  function beginMission(newAttempt=false){
    if(newAttempt){campaignScore=0;runElapsedMs=0;runRecorded=false;runRecordId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);if(ui.timer)ui.timer.textContent='00:00'}
    updateMenu();resetMission();running=true;paused=false;done=false;
    prepareAudio();
    startMusic();
    ui.intro.hidden=true;ui.finish.hidden=true;ui.gameOver.hidden=true;
    requestAnimationFrame(()=>{if(running&&!paused)canvas.focus({preventScroll:true})});
    last=performance.now();fpsWindowStart=last;fpsFrames=0;requestAnimationFrame(loop);
  }
  function togglePause(){
    if(!running)return;paused=!paused;
    document.getElementById('pauseButton').textContent=paused?'▶':'Ⅱ';
  }
  function nextMission(){
    if(missionIndex<missions.length-1){missionIndex++;beginMission()}else{missionIndex=0;campaignScore=0;runElapsedMs=0;runRecorded=false;runRecordId='';if(ui.timer)ui.timer.textContent='00:00';updateMenu();resetMission();ui.finish.hidden=true;ui.intro.hidden=false}
  }

  const controls={ArrowUp:'forward',KeyW:'forward',ArrowDown:'back',KeyS:'back',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'jump',ShiftLeft:'sprint',ShiftRight:'sprint',KeyZ:'attack',KeyJ:'attack',KeyX:'power',KeyE:'power'};
  const controlsByKey={arrowup:'forward',w:'forward',arrowdown:'back',s:'back',arrowleft:'left',a:'left',arrowright:'right',d:'right',' ':'jump',spacebar:'jump',shift:'sprint',z:'attack',j:'attack',x:'power',e:'power'};
  const keyboardHeld=new Map(),pointerHeld=new Set();
  function controlForEvent(e){return controls[e.code]||controlsByKey[String(e.key||'').toLowerCase()]||null}
  function isTextEntry(target){return target instanceof Element&&target.matches('input,textarea,select,[contenteditable="true"]')}
  function refreshControl(control){keys[control]=pointerHeld.has(control)||[...keyboardHeld.values()].includes(control)}
  function clearControls(){keyboardHeld.clear();pointerHeld.clear();for(const key of Object.keys(keys))keys[key]=false;jumpQueued=false}
  addEventListener('keydown',e=>{
    if(e.code==='Escape'||e.key==='Escape'){e.preventDefault();if(!ui.leaderboard.hidden)closeLeaderboard();else togglePause();return}
    if(isTextEntry(e.target))return;
    const control=controlForEvent(e);
    if(control){
      e.preventDefault();
      const wasActive=keys[control];keyboardHeld.set(e.code||e.key,control);refreshControl(control);
      if(control==='jump'&&!wasActive)jumpQueued=true;
    }
  });
  addEventListener('keyup',e=>{if(isTextEntry(e.target))return;const control=controlForEvent(e);if(control){e.preventDefault();keyboardHeld.delete(e.code||e.key);refreshControl(control)}});
  document.addEventListener('focusin',e=>{if(isTextEntry(e.target))clearControls()});
  addEventListener('blur',clearControls);
  canvas.addEventListener('pointerdown',e=>{canvas.focus({preventScroll:true});pointerHeld.add('attack');refreshControl('attack');setTimeout(()=>{pointerHeld.delete('attack');refreshControl('attack')},80)});
  document.querySelectorAll('.mobile-controls button').forEach(b=>{
    const k=b.dataset.key;
    const down=e=>{e.preventDefault();const wasActive=keys[k];pointerHeld.add(k);refreshControl(k);if(k==='jump'&&!wasActive)jumpQueued=true};
    const up=e=>{e.preventDefault();pointerHeld.delete(k);refreshControl(k)};
    b.addEventListener('pointerdown',e=>{down(e);try{b.setPointerCapture(e.pointerId)}catch{}});b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearControls()});
  ui.playerName.addEventListener('input',()=>{ui.playerName.setCustomValidity('');try{localStorage.setItem('puente.player.name',getPlayerName())}catch{}});
  ui.characterChoices.forEach(input=>input.addEventListener('change',()=>{if(input.checked)applyCharacterChoice(input.value)}));
  document.getElementById('startButton').addEventListener('click',()=>{
    const name=getPlayerName();ui.playerName.value=name;
    if(name.length<2){ui.playerName.setCustomValidity('Escribe un apodo de al menos 2 caracteres.');ui.playerName.reportValidity();ui.playerName.focus();return}
    ui.playerName.setCustomValidity('');try{localStorage.setItem('puente.player.name',name)}catch{}
    beginMission(true);
  });
  document.getElementById('retryButton').addEventListener('click',()=>beginMission(true));
  document.getElementById('restartButton').addEventListener('click',nextMission);
  document.getElementById('pauseButton').addEventListener('click',togglePause);
  let leaderboardResumeGame=false;
  const closeLeaderboard=()=>{ui.leaderboard.hidden=true;if(leaderboardResumeGame)paused=false;leaderboardResumeGame=false;document.getElementById('leaderboardButton').focus()};
  document.getElementById('leaderboardButton').addEventListener('click',()=>{renderLeaderboard();leaderboardResumeGame=running&&!paused;if(leaderboardResumeGame)paused=true;ui.leaderboard.hidden=false;document.getElementById('closeLeaderboard').focus()});
  document.getElementById('closeLeaderboard').addEventListener('click',closeLeaderboard);
  ui.leaderboard.addEventListener('click',e=>{if(e.target===ui.leaderboard)closeLeaderboard()});
  document.getElementById('clearLeaderboard').addEventListener('click',()=>{if(!confirm('¿Borrar los récords guardados en este navegador?'))return;try{localStorage.removeItem(LEADERBOARD_KEY)}catch{}renderLeaderboard()});
  ui.musicButton.addEventListener('click',()=>setMusicEnabled(!musicEnabled));

  updateMenu();resetMission();renderLeaderboard();loadHeroModel();resize();render(0);
})();
