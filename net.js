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
  let members = [];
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
          Number.isInteger(r.count) && r.count > 0 && r.count < (r.mode === '3v3' ? 6 : 2));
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
    if (latest?.count === data.count) return;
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
    members = list;
    hostId = members[0]?.id || '';
    emit('presence', { members, hostId, isHost: hostId === myId, myId });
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
    myProfile = { ...myProfile, ...patch };
    if (channel) await channel.track(myProfile);
  }

  function leaveRoom() {
    unlist();
    generation++;
    cancelJoin?.();
    cancelJoin = null;
    const room = channel, sb = client;
    channel = client = null;
    members = [];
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
    if (!channel) return;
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
    if (!channel) return;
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
        members
      };
    }
  };
})();
