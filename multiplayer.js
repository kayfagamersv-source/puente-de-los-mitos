/* Private, invite-code multiplayer prototype. PeerJS provides WebRTC signaling. */
export function createMultiplayer(){
  const $=id=>document.getElementById(id),status=$('roomStatus'),codeInput=$('roomCode');
  const peers=new Map(),profiles=new Map(),calls=new Map(),audioNodes=new Map(),audioMonitors=new Map(),speakingPeers=new Set();
  let peer=null,host=false,room='',name='',style='itzel',stream=null,micOn=false,lastState=0,pendingGuests=0;
  const setStatus=message=>{if(status)status.textContent=message};
  const dispatch=(type,detail)=>window.dispatchEvent(new CustomEvent(`puente:${type}`,{detail}));
  const safeName=value=>String(value||'Jugador').replace(/[<>\u0000-\u001f]/g,'').trim().replace(/\s+/g,' ').slice(0,16)||'Jugador';
  function updateRoster(){
    const people=[{id:peer?.id,name,style},...Array.from(profiles,([id,p])=>({id,...p}))].filter((p,i,a)=>p.id&&a.findIndex(q=>q.id===p.id)===i);
    const open=people.length;
    $('voiceButton').disabled=!peer||open<2;
    $('voiceButton').setAttribute('aria-pressed',String(micOn));
    $('voiceButton').textContent=micOn?'Silenciar micrófono':'Activar micrófono';
    $('leaveRoom').disabled=!peer;
    setStatus(`Sala ${room} · ${open}/5 jugadores${micOn?' · micrófono activo':''}. Comparte el código para invitar.`);
    const summary=`Sala ${room} · ${open}/5 jugadores${micOn?' · micrófono activo':''}`;
    setStatus(`${summary}. Comparte el código para invitar.`);
    $('roomHud').hidden=!peer;$('roomHudStatus').textContent=summary;$('roomHudMic').textContent=micOn?'Silenciar':'Activar micrófono';
    $('roomHudStatus').textContent=`CHAT DE VOZ · ${room} · ${open}/5`;
    $('roomHudPlayers').textContent=people.map(p=>p.name).join(' · ')||'Esperando jugadores…';
    const playerList=$('roomHudPlayers');playerList.replaceChildren();
    people.forEach(player=>{
      const chip=document.createElement('span'),indicator=document.createElement('small');
      chip.className='room-player';chip.dataset.playerId=player.id;chip.append(document.createTextNode(player.name));
      indicator.className='voice-indicator';indicator.textContent='HABLANDO';indicator.setAttribute('aria-label','Está hablando');
      chip.append(indicator);playerList.append(chip);chip.classList.toggle('is-speaking',speakingPeers.has(player.id));
    });
    $('roomHudMic').textContent=micOn?'🔇 Silenciar micrófono':'🎙 Activar micrófono';$('roomHudMic').setAttribute('aria-pressed',String(micOn));
    dispatch('roster',{players:people,room});
  }
  function addRoomMessage(sender,message){
    const list=$('roomMessages'),item=document.createElement('li'),author=document.createElement('strong'),body=document.createElement('span');
    author.textContent=`${safeName(sender)}: `;body.textContent=String(message).slice(0,160);item.append(author,body);list.append(item);
    while(list.children.length>30)list.firstElementChild.remove();list.scrollTop=list.scrollHeight;
  }
  function setSpeaking(id,active){
    if(active)speakingPeers.add(id);else speakingPeers.delete(id);
    for(const chip of $('roomHudPlayers').children)if(chip.dataset.playerId===id)chip.classList.toggle('is-speaking',active);
    dispatch('speaking',{id,speaking:active});
  }
  function stopSpeakingMonitor(id){
    const monitor=audioMonitors.get(id);if(!monitor)return;
    cancelAnimationFrame(monitor.frame);try{monitor.source.disconnect();monitor.analyser.disconnect();monitor.context.close()}catch{}
    audioMonitors.delete(id);setSpeaking(id,false);
  }
  function monitorRemoteAudio(id,remoteStream){
    stopSpeakingMonitor(id);const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;
    try{
      const context=new AudioContextClass(),source=context.createMediaStreamSource(remoteStream),analyser=context.createAnalyser();
      analyser.fftSize=512;analyser.smoothingTimeConstant=.25;source.connect(analyser);
      const samples=new Uint8Array(analyser.fftSize),monitor={context,source,analyser,frame:0};audioMonitors.set(id,monitor);
      let speaking=false,loudSince=0,quietSince=0;
      const measure=()=>{
        if(audioMonitors.get(id)!==monitor)return;
        analyser.getByteTimeDomainData(samples);let total=0;
        for(const sample of samples){const value=(sample-128)/128;total+=value*value}
        const level=Math.sqrt(total/samples.length),now=performance.now();
        if(level>.035){if(!loudSince)loudSince=now;quietSince=0;if(!speaking&&now-loudSince>120){speaking=true;setSpeaking(id,true)}}
        else{loudSince=0;if(!quietSince)quietSince=now;if(speaking&&now-quietSince>320){speaking=false;setSpeaking(id,false)}}
        monitor.frame=requestAnimationFrame(measure);
      };
      context.resume().catch(()=>{});measure();
    }catch{}
  }
  function announce(){
    const roster=[{id:peer.id,name,style},...Array.from(profiles,([id,p])=>({id,...p}))];
    for(const conn of peers.values())if(conn.open)conn.send({type:'roster',players:roster});
    updateRoster();
  }
  function connectTo(id){
    if(!peer||id===peer.id||peers.has(id))return;
    if(peer.id.localeCompare(id)>0)return;
    const conn=peer.connect(id,{reliable:true,metadata:{name,style}});registerConnection(conn,false);
  }
  function registerConnection(conn,incoming){
    let hostSlotPending=!!(incoming&&host);
    conn.on('open',()=>{
      if(hostSlotPending){pendingGuests=Math.max(0,pendingGuests-1);hostSlotPending=false}
      if(peers.has(conn.peer)&&peers.get(conn.peer)!==conn){conn.close();return}
      peers.set(conn.peer,conn);
      conn.send({type:'hello',name,style});
      if(host)conn.send({type:'roster',players:[{id:peer.id,name,style},...Array.from(profiles,([id,p])=>({id,...p}))]});
      if(stream)callPeer(conn.peer);
      updateRoster();
    });
    conn.on('data',message=>{
      if(!message||typeof message!=='object')return;
      if(message.type==='hello'){
        profiles.set(conn.peer,{name:safeName(message.name),style:message.style==='amaru'?'amaru':'itzel'});
        if(host)announce();else updateRoster();
        for(const p of peers.keys())if(p!==conn.peer)connectTo(p);
      }else if(message.type==='roster'){
        for(const p of message.players||[]){if(!p?.id||p.id===peer.id)continue;profiles.set(p.id,{name:safeName(p.name),style:p.style==='amaru'?'amaru':'itzel'});connectTo(p.id)}
        updateRoster();
      }else if(message.type==='full'){
        conn.close();if(!host){leave();setStatus('La sala ya está llena.')}
      }else if(message.type==='chat'){
        addRoomMessage(message.name,message.text);
      }else if(message.type==='state'){
        if(message.player!==peer.id)dispatch('state',message);
      }
    });
    conn.on('close',()=>{if(hostSlotPending){pendingGuests=Math.max(0,pendingGuests-1);hostSlotPending=false}peers.delete(conn.peer);profiles.delete(conn.peer);closePeerMedia(conn.peer);if(host)announce();else updateRoster();dispatch('peer-left',{id:conn.peer})});
    conn.on('error',()=>{if(!conn.open){if(hostSlotPending){pendingGuests=Math.max(0,pendingGuests-1);hostSlotPending=false}peers.delete(conn.peer);updateRoster()}});
  }
  function closePeerMedia(id){calls.get(id)?.close();calls.delete(id);stopSpeakingMonitor(id);const audio=audioNodes.get(id);if(audio){audio.srcObject=null;audio.remove();audioNodes.delete(id)}}
  function callPeer(id){
    if(!stream||calls.has(id)||!peer)return;
    const call=peer.call(id,stream,{metadata:{room}});if(call)registerCall(call);
  }
  function registerCall(call){
    const old=calls.get(call.peer);if(old&&old!==call){if(!stream){call.close();return}calls.delete(call.peer);old.close()}
    calls.set(call.peer,call);
    call.on('stream',remote=>{let audio=audioNodes.get(call.peer);if(!audio){audio=document.createElement('audio');audio.autoplay=true;audio.playsInline=true;audio.className='voice-audio';document.body.append(audio);audioNodes.set(call.peer,audio)}audio.srcObject=remote;audio.play().catch(()=>setStatus('Pulsa la página para permitir reproducir la voz.'));monitorRemoteAudio(call.peer,remote)});
    const clear=()=>{if(calls.get(call.peer)===call){calls.delete(call.peer);stopSpeakingMonitor(call.peer);const audio=audioNodes.get(call.peer);if(audio){audio.srcObject=null;audio.remove();audioNodes.delete(call.peer)}}};
    call.on('close',clear);call.on('error',clear);
  }
  function startPeer(id){
    return new Promise((resolve,reject)=>{
      if(!window.Peer){reject(new Error('No se pudo cargar el servicio de conexión. Revisa internet y vuelve a intentar.'));return}
      peer=new window.Peer(id);peer.on('open',()=>{ $('leaveRoom').disabled=false;updateRoster();resolve() });
      peer.on('connection',conn=>{
        if(host&&peers.size+pendingGuests>=4){conn.on('open',()=>conn.send({type:'full'}));setStatus('La sala ya tiene 5 jugadores.');setTimeout(()=>conn.close(),400);return}
        if(host)pendingGuests++;registerConnection(conn,true);
      });
      peer.on('call',call=>{if(stream)call.answer(stream);else call.answer();registerCall(call)});
      peer.on('error',error=>{const msg=error.type==='unavailable-id'?'Ese código de sala ya está ocupado; crea otra sala.':error.type==='peer-unavailable'?'No encontramos esa sala. Verifica el código.':'Conexión fallida. Comprueba internet y vuelve a intentar.';setStatus(msg);dispatch('error',{message:msg})});
      peer.on('disconnected',()=>setStatus('Se perdió la conexión de sala. Pulsa salir e inténtalo de nuevo.'));
    });
  }
  async function createRoom(){
    if(peer)return;name=safeName($('playerName').value);if(name.length<2){setStatus('Escribe un apodo de al menos 2 caracteres.');$('playerName').focus();return}
    style=document.querySelector('input[name="characterChoice"]:checked')?.value||'itzel';room=Math.random().toString(36).slice(2,8).toUpperCase();host=true;
    $('roomCode').value=room;setStatus('Creando sala…');
    try{await startPeer(`mitos-${room.toLowerCase()}`);setStatus(`Sala ${room} lista · 1/5 jugadores. Comparte el código con tus amigos.`);$('voiceButton').disabled=true;$('leaveRoom').disabled=false;dispatch('roster',{players:[{id:peer.id,name,style}],room})}
    catch(error){peer?.destroy();peer=null;host=false;setStatus(error.message)}
  }
  async function joinRoom(){
    if(peer)return;name=safeName($('playerName').value);if(name.length<2){setStatus('Escribe un apodo de al menos 2 caracteres.');$('playerName').focus();return}
    style=document.querySelector('input[name="characterChoice"]:checked')?.value||'itzel';room=String(codeInput.value||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(room.length<5){setStatus('Escribe el código de sala de 5 a 8 caracteres.');return}
    host=false;setStatus('Buscando la sala…');
    try{await startPeer();const conn=peer.connect(`mitos-${room.toLowerCase()}`,{reliable:true,metadata:{name,style}});registerConnection(conn,true);setStatus(`Conectando a la sala ${room}…`)}
    catch(error){peer?.destroy();peer=null;setStatus(error.message)}
  }
  async function toggleMic(){
    if(!peer)return;
    if(micOn){for(const track of stream?.getAudioTracks()||[])track.enabled=false;micOn=false;updateRoster();return}
    try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});micOn=true;for(const id of peers.keys()){calls.get(id)?.close();calls.delete(id);callPeer(id)}updateRoster()}
    catch{setStatus('No se pudo activar el micrófono. Revisa el permiso del navegador y usa HTTPS.')}
  }
  function sendState(state){
    if(!peer||!state||performance.now()-lastState<70)return;lastState=performance.now();
    const packet={type:'state',player:peer.id,name,style,...state};for(const conn of peers.values())if(conn.open)conn.send(packet);
  }
  function sendChat(text){
    if(!peer||!text)return;const message=String(text).replace(/[<>\u0000-\u001f]/g,' ').trim().slice(0,160);if(!message)return;
    addRoomMessage(name,message);for(const conn of peers.values())if(conn.open)conn.send({type:'chat',name,text:message});
  }
  function leave(){
    for(const id of peers.keys())closePeerMedia(id);peers.clear();profiles.clear();pendingGuests=0;
    stream?.getTracks().forEach(t=>t.stop());stream=null;micOn=false;peer?.destroy();peer=null;host=false;room='';
    $('voiceButton').disabled=true;$('leaveRoom').disabled=true;$('roomHud').hidden=true;setStatus('Saliste de la sala.');dispatch('roster',{players:[]});dispatch('clear');
  }
  $('createRoom').addEventListener('click',createRoom);$('joinRoom').addEventListener('click',joinRoom);$('voiceButton').addEventListener('click',toggleMic);$('leaveRoom').addEventListener('click',leave);
  $('roomHudMic').addEventListener('click',toggleMic);$('roomHudLeave').addEventListener('click',leave);
  $('roomChatForm').addEventListener('submit',event=>{event.preventDefault();sendChat($('roomChatInput').value);$('roomChatInput').value='';$('roomChatInput').focus()});
  window.addEventListener('beforeunload',leave);
  return {sendState,leave,get active(){return !!peer}};
}
