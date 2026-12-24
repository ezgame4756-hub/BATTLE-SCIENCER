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
    client = null;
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
    if (!client) {
      client = createClientFn(url, anonKey, {
        realtime: { params: { eventsPerSecond: 20 } }
      });
    }
    return client;
  }

  function emit(event, data) {
    if (listeners[event]) listeners[event](data);
  }

  function syncPresence() {
    if (!channel) return;
    const state = channel.presenceState();
    const list = [];
    for (const [key, entries] of Object.entries(state)) {
      const latest = entries[entries.length - 1];
      if (latest) list.push({ id: key, ...latest });
    }
    list.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || a.id.localeCompare(b.id));
    members = list;
    hostId = members[0]?.id || '';
    emit('presence', { members, hostId, isHost: hostId === myId, myId });
  }

  async function joinRoom(code, profile) {
    await leaveRoom();
    const sb = await ensureClient();
    roomCode = code.trim().toUpperCase();
    myId = myId || (crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10));
    myProfile = { ...myProfile, ...profile, joinedAt: Date.now() };

    channel = sb.channel(`battle:${roomCode}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: myId }
      }
    });

    channel
      .on('presence', { event: 'sync' }, syncPresence)
      .on('broadcast', { event: 'm' }, ({ payload }) => emit('move', payload))
      .on('broadcast', { event: 'a' }, ({ payload }) => emit('action', payload))
      .on('broadcast', { event: 'h' }, ({ payload }) => emit('hit', payload))
      .on('broadcast', { event: 'g' }, ({ payload }) => emit('game', payload));

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('방 연결 시간이 초과되었습니다.')), 10000);
      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          await channel.track(myProfile);
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timer);
          reject(new Error(`채널 연결 실패: ${status}`));
        }
      });
    });
  }

  async function updateProfile(patch) {
    myProfile = { ...myProfile, ...patch };
    if (channel) await channel.track(myProfile);
  }

  async function leaveRoom() {
    if (channel) {
      try { await channel.untrack(); } catch {}
      try { await channel.unsubscribe(); } catch {}
      channel = null;
    }
    members = [];
    hostId = '';
    roomCode = '';
    lastMoveSig = '';
  }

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
