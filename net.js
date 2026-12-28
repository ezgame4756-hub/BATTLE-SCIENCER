// 최적화된 Supabase Realtime 멀티플레이어 모듈
// - 로컬 훈련 중에는 연결하지 않음 (커넥션 0)
// - 위치 동기화: 최대 15Hz, 정지/미변화 시 전송 생략, 정수 반올림
// - 스킬/피격: 이벤트 발생 시에만 1회 전송
// - 방장(Host) 자동 선출로 판정 일관성 유지

(() => {
  'use strict';

  const STORAGE_KEY = 'battle.supabase.v1';
  const MOVE_INTERVAL_MS = 66; // ~15Hz
  let createClientFn = null;
  let client = null;
  let generation = 0;
  let cancelJoin = null;
  let cleanup = Promise.resolve();
  let channel = null;
  let roomCode = '';
  let myId = '';
  let myProfile = { name: '아인슈타인', character: 'einstein', team: 0, ready: false };
  let members = [], viewers = 0;
  let hostId = '';
  let lastMoveSentAt = 0;
  let lastMoveSig = '';
  let listeners = {};

  function getSavedConfig() {
    const base = window.SUPABASE_CONFIG || {};
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch {}
    return {
      url: (base.url || saved.url || '').trim(),
      anonKey: (base.anonKey || saved.anonKey || '').trim()
    };
  }

  function saveConfig(url, anonKey) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() }));
    } catch {}
  }

  async function ensureClient() {
    const { url, anonKey } = getSavedConfig();
    if (!url || !anonKey) {
      throw new Error('Supabase URL과 Anon Key가 설정되지 않았습니다.');
    }
    if (!createClientFn) {
      const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      createClientFn = mod.createClient;
    }
    return createClientFn(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 20 } }
    });
  }

  function emit(event, data) {
    if (listeners[event]) listeners[event](data);
  }

  // Only public hosts publish Presence. Browsers subscribe without tracking.
  const directory = 'battle-directory-v1';
  let reader = null, readVersion = 0, listing = null, latest = null;
  function stopBrowsing() {
    readVersion++;
    const old = reader;
    reader = null;
    if (old) {
      old.realtime.disconnect();
      old.removeAllChannels().catch(() => {});
    }
  }
  async function browse() {
    stopBrowsing();
    const version = readVersion;
    try {
      const sb = await ensureClient();
      if (version !== readVersion) return sb.realtime.disconnect();
      reader = sb;
      const feed = sb.channel(directory);
      feed.on('presence', {event:'sync'}, () => {
        if (reader !== sb) return;
        const rooms = Object.values(feed.presenceState()).flat().filter(r =>
          typeof r.code === 'string' && r.code.length <= 8 && r.code &&
          typeof r.name === 'string' && ['1v1','3v3'].includes(r.mode) &&
          Number.isInteger(r.count) && r.count > 0 && (r.playing || r.count < (r.mode === '3v3' ? 6 : 2)));
        emit('rooms', rooms);
      }).subscribe(status => {
        if (reader === sb && ['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)) emit('rooms', null);
      });
    } catch { if (version === readVersion) emit('rooms', null); }
  }
  function unlist() {
    const old = listing;
    listing = latest = null;
    if (old && client) client.removeChannel(old).catch(() => {});
  }
  function advertise(data) {
    if (!client || !myId || hostId !== myId || !myProfile.isPublic) return;
    if (latest?.count === data.count && !!latest.playing === !!data.playing && latest.nextTeam === data.nextTeam &&
        latest.mode===data.mode && latest.rule===data.rule && latest.arena===data.arena) return;
    latest = data;
    if (listing) {
      if (listing.state === 'joined') listing.track(data);
      return;
    }
    const feed = listing = client.channel(directory, {config:{presence:{key:myId}}});
    feed.on('presence', {event:'sync'}, () => {}).subscribe(async status => {
      if (listing !== feed) return;
      if (status === 'SUBSCRIBED') {
        const result = await feed.track(latest);
        if (listing === feed && result !== 'ok') emit('listingError');
      } else if (listing === feed) emit('listingError');
    });
  }

  function syncPresence() {
    if (!channel) return;
    const state = channel.presenceState();
    const list = [];
    for (const [key, entries] of Object.entries(state)) {
      const latest = entries[entries.length - 1];
      if (latest) list.push({ id: key, ...latest });
    }
    list.sort((a, b) => Number(!!b.creator) - Number(!!a.creator) || (a.joinedAt || 0) - (b.joinedAt || 0) || a.id.localeCompare(b.id));
    viewers = list.filter(m => m.spectator).length;
    const previous = new Map(members.map(m => [m.id,m]));
    const former = previous.get(hostId);
    members = list.filter(m => !m.spectator).map(m => {
      const cached = previous.get(m.id);
      return !cached || (m.creator && !cached.creator) ? m : cached;
    });
    if (former?.creator && members.includes(former)) {
      members.splice(members.indexOf(former),1);
      members.unshift(former);
    }
    const successor = members[0];
    const transfer = former?.creator && successor && !members.some(m=>m.id===former.id) && !successor.creator;
    if (transfer) {
      // All peers use the same join order, excluding observers. Republish the new
      // owner's role so clients joining later also discover the current host.
      const {mode,isPublic,aiMask,aiCharacters,arena,rule} = former;
      Object.assign(successor,{creator:true,mode,isPublic,aiMask,aiCharacters,arena,rule,
        revision:former.revision+1,playing:false});
      for (const member of members) member.ready=false;
      if (successor.id === myId) {
        const {presence_ref,id,...profile} = successor;
        myProfile = profile;
        channel.track(profile).catch(()=>{});
      }
    }
    hostId = successor?.creator ? successor.id : '';
    if (hostId === myId) assignSeats();
    notifyRoom(transfer ? former.id : '');
    if (hostId === myId) publishLobby();
    else if (members.length) sendEvent('seat',{sync:true});
  }

  // Presence identifies connections. Frequent lobby changes use host broadcasts.
  function notifyRoom(previousHost='') {
    emit('presence', { previousHost, members, hostId, isHost: hostId === myId, myId, viewers });
  }
  // Keep each human's seat stable. Prefer open spaces before replacing a bot.
  function assignSeats(){
    const host=members[0], size=host.mode==='3v3'?3:1;
    const taken=new Set();
    const valid=m=>Number.isInteger(m.seat)&&m.seat>=0&&m.seat<size;
    for(const m of members){
      const key=m.team*3+m.seat;
      if(valid(m)&&!taken.has(key))taken.add(key);
      else delete m.seat;
    }
    for(const m of members){
      if(valid(m))continue;
      const order=[m.team,1-m.team].flatMap(team=>Array.from({length:size},(_,i)=>team*3+i));
      const key=order.slice(0,size).find(k=>!taken.has(k)&&!(host.aiMask&(1<<k)))??order.find(k=>!taken.has(k));
      if(key==null)continue;
      taken.add(key);m.team=Math.floor(key/3);m.seat=key%3;
      if(host.aiMask&(1<<key)){
        host.aiMask&=~(1<<key);
        for(const player of members)player.ready=false;
      }
    }
  }
  function publishLobby() {
    const {mode,isPublic,arena,rule}=members[0];
    sendEvent('lobby', { mode,isPublic,arena,rule,seats:members.map(({id,team,seat,character,name,ready,readyRevision,aiMask,aiCharacters,revision,playing}) =>
      ({id,team,seat,character,name,ready,readyRevision,aiMask,aiCharacters,revision,playing})) });
  }
  function changeSeat(id, patch) {
    const seat = members.find(m => m.id === id);
    if (!seat || hostId !== myId) return;
    if (patch.team != null && patch.team!==seat.team) {
      if (members.filter(m=>m.team===patch.team).length >= (members[0].mode==='3v3'?3:1))return;
      delete seat.seat;
    }
    if (id === hostId) {
      if(patch.mode){
        if(seat.playing||!['1v1','3v3'].includes(patch.mode))return;
        if(patch.mode==='1v1'&&[0,1].some(team=>members.filter(m=>m.team===team).length>1))return;
        if(patch.mode==='1v1')seat.aiMask&=9;
        Object.assign(myProfile,{mode:patch.mode,arena:patch.arena,rule:patch.rule});
        // Only capacity affects admission before a new peer receives the lobby broadcast.
        if(patch.mode!==seat.mode)channel.track(myProfile).catch(()=>{});
      }
      Object.assign(seat, patch);
      if (patch.mode || patch.playing || patch.aiMask != null) for (const m of members) m.ready = false;
    } else if (!members[0].playing) {
      if (patch.team === 0 || patch.team === 1) seat.team = patch.team;
      if (typeof patch.character==='string' && (['einstein','curie','turing'].includes(patch.character)||Object.hasOwn(window.academy,patch.character))) {
        seat.character=patch.character;
        if(typeof patch.name==='string')seat.name=patch.name.slice(0,24);
      }
      seat.ready = patch.ready === true && patch.readyRevision === members[0].revision;
      seat.readyRevision = patch.readyRevision;
    }
    assignSeats();
    publishLobby();
    notifyRoom();
  }

  async function joinRoom(code, profile) {
    const previous = leaveRoom();
    const ticket = generation;
    await previous;
    if (ticket !== generation) return false;
    const sb = await ensureClient();
    if (ticket !== generation) { sb.realtime.disconnect(); return false; }
    client = sb;
    roomCode = code.trim().toUpperCase();
    myId = (crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10));
    myProfile = { ...myProfile, ...profile, joinedAt: Date.now() };

    channel = sb.channel(`battle:${roomCode}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: myId }
      }
    });

    const room = channel;
    const active = () => ticket === generation && room === channel;
    room.on('presence', { event: 'sync' }, () => { if (active()) syncPresence(); });
    room.on('broadcast',{event:'seat'},({payload})=>{
      if (!active() || hostId !== myId || payload.id === hostId) return;
      if (payload.sync) publishLobby();
      else if (payload.patch) changeSeat(payload.id, payload.patch);
    });
    room.on('broadcast',{event:'lobby'},({payload})=>{
      if (!active() || !Array.isArray(payload.seats)) return;
      // A freshly joined peer can receive the pre-transfer Presence snapshot.
      // Reconcile it with the elected owner's room broadcast.
      if (!hostId && members[0]?.id === payload.id && payload.seats[0]?.id === payload.id) {
        hostId=payload.id;
        Object.assign(members[0],{creator:true,mode:payload.mode,isPublic:!!payload.isPublic});
      }
      if (payload.id !== hostId) return;
      for (const seat of payload.seats) {
        const member = members.find(m => m.id === seat.id);
        if (!member) continue;
        member.team = seat.team === 1 ? 1 : 0;
        member.seat = seat.seat;
        if(typeof seat.name==='string')member.name=seat.name;
        if(typeof seat.character==='string')member.character=seat.character;
        member.ready = seat.ready === true;
        member.readyRevision = seat.readyRevision;
        if (member.id === hostId) {
          member.mode=payload.mode==='3v3'?'3v3':'1v1';
          member.arena=payload.arena;
          member.rule=payload.rule;
          member.revision = seat.revision;
          member.playing = seat.playing === true;
          member.aiMask = seat.aiMask & 63;
          member.aiCharacters = Array.isArray(seat.aiCharacters)?seat.aiCharacters.slice(0,6):[];
        }
      }
      notifyRoom();
    });
    for (const [event, name] of Object.entries({m:'move', a:'action', h:'hit', g:'game'})) {
      room.on('broadcast', { event }, ({payload}) => { if (active()) emit(name, payload); });
    }

    try {
      return await new Promise((resolve, reject) => {
        let joined = false;
        const timer = setTimeout(() => reject(new Error('방 연결 시간이 초과되었습니다.')), 10000);
        cancelJoin = () => { clearTimeout(timer); resolve(false); };
        room.subscribe(async status => {
          if (!active()) return;
          if (status === 'SUBSCRIBED') {
            try {
              const result = await room.track(myProfile);
              if (!active()) return;
              if (result !== 'ok') throw new Error('참가자 등록 실패');
              joined = true;
              clearTimeout(timer);
              cancelJoin = null;
              resolve(true);
            } catch (err) { reject(err); }
          } else if (['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)) {
            if (!joined) return reject(new Error('채널 연결 실패: ' + status));
            leaveRoom();
            emit('disconnect');
          }
        });
      });
    } catch (err) {
      if (active()) leaveRoom();
      throw err;
    }
  }

  async function updateProfile(patch) {
    if (!channel || myProfile.spectator) return;
    if (myId === hostId) changeSeat(myId,patch);
    else sendEvent('seat',{patch});
  }

  function leaveRoom() {
    unlist();
    generation++;
    cancelJoin?.();
    cancelJoin = null;
    const room = channel, sb = client;
    channel = client = null;
    members = []; viewers = 0;
    hostId = roomCode = myId = lastMoveSig = '';
    lastMoveSentAt = 0;
    myProfile = { team: 0, ready: false };
    if (!sb) return cleanup;
    // Detach handlers immediately. Bound cleanup even if the socket is gone.
    cleanup = (async () => {
      let timer;
      try {
        const release = async () => {
          if (!room) return;
          if (sb.realtime.isConnected()) {
            try { await room.untrack({timeout: 600}); } catch {}
          }
          await sb.removeChannel(room);
        };
        await Promise.race([release(), new Promise(resolve => { timer = setTimeout(resolve, 1200); })]);
      } catch {} finally {
        clearTimeout(timer);
        sb.realtime.disconnect();
      }
    })();
    return cleanup;
  }

  window.addEventListener('pagehide', () => {
    stopBrowsing();
    const sb = client;
    leaveRoom();
    sb?.realtime.disconnect();
  });

  // 위치 전송 최적화: 15Hz 제한 + 변화 없을 시 스킵
  function sendMove(unit) {
    if (!channel || myProfile.spectator) return;
    const now = performance.now();
    if (now - lastMoveSentAt < MOVE_INTERVAL_MS) return;

    const x = Math.round(unit.x);
    const y = Math.round(unit.y);
    const vx = Math.round(unit.vx);
    const vy = Math.round(unit.vy);
    const dx = Math.round(unit.dx * 100) / 100;
    const dy = Math.round(unit.dy * 100) / 100;
    const sig = `${x},${y},${vx},${vy},${dx},${dy}`;
    if (sig === lastMoveSig) return;

    lastMoveSig = sig;
    lastMoveSentAt = now;
    channel.send({
      type: 'broadcast',
      event: 'm',
      payload: { id: myId, x, y, vx, vy, dx, dy }
    });
  }

  function sendEvent(event, payload) {
    if (!channel || (myProfile.spectator && event !== 'seat')) return;
    channel.send({
      type: 'broadcast',
      event,
      payload: { id: myId, ...payload }
    });
  }

  window.battleNet = {
    browse, stopBrowsing, advertise, unlist,
    getSavedConfig,
    saveConfig,
    joinRoom,
    leaveRoom,
    updateProfile,
    sendMove,
    sendAction: (code, extra = {}) => sendEvent('a', { code, ...extra }),
    sendHit: (payload) => sendEvent('h', payload),
    sendGame: (payload) => sendEvent('g', payload),
    on(event, fn) { listeners[event] = fn; },
    get state() {
      return {
        connected: Boolean(channel),
        roomCode,
        myId,
        hostId,
        isHost: Boolean(myId && hostId === myId),
        viewers, members
      };
    }
  };
})();
