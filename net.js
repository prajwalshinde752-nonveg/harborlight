/**
 * net.js — Dual Multiplayer Transport:
 * Uses local server.py HTTP endpoints when available, and automatically
 * falls back to serverless WebRTC P2P (PeerJS) on static hosts like GitHub Pages.
 */
window.HarborNet = (() => {
  'use strict';

  const FRAGMENTS = [
    {
      full: 'Keeper’s Ledger: Lighthouse relay was shut off manually at 00:42 with a duplicate brass key.',
      incomplete: 'Keeper’s Ledger: Lighthouse relay was shut off manually at [REDACTED].',
    },
    {
      full: 'Radar Log: Marcus’s real maintenance key never left his desk in the radio shack.',
      incomplete: 'Radar Log: Marcus’s real maintenance key was found [REDACTED].',
    },
    {
      full: 'West Watch: Lt. Priya confirmed zero boats crossed the channel all midnight.',
      incomplete: 'West Watch: Lt. Priya confirmed [REDACTED] crossed the channel.',
    },
    {
      full: 'Weather Post: Fresh lighthouse lantern oil was spotted on Dr. Vance’s coat sleeve.',
      incomplete: 'Weather Post: Fresh [REDACTED] was spotted on Dr. Vance’s coat sleeve.',
    },
    {
      full: 'Backup Power: Relay breakers tripped at 00:41, darkening the harbor path for 90 seconds.',
      incomplete: 'Backup Power: Relay breakers tripped around [REDACTED].',
    },
    {
      full: 'Boathouse Log: Victor was locked in the archives cataloging tide charts.',
      incomplete: 'Boathouse Log: Victor was in the [REDACTED] cataloging charts.',
    },
  ];

  let transport = null; // 'http' | 'p2p'
  let roomCode = null;
  let myId = null;
  let peer = null;
  let isHost = false;
  let hostConn = null; // client -> host DataConnection
  const clientConns = new Map(); // host -> client DataConnections
  let roomState = null;

  function makeCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function assignFragments(playersObj) {
    const pids = Object.keys(playersObj);
    if (!pids.length) return;
    const pool = [...FRAGMENTS].sort(() => Math.random() - 0.5);
    const incPid = pids.length >= 3 ? pids[Math.floor(Math.random() * pids.length)] : null;
    pids.forEach((pid, i) => {
      const f = pool[i % pool.length];
      const inc = pid === incPid;
      playersObj[pid].isIncomplete = inc;
      playersObj[pid].fragment = inc ? f.incomplete : f.full;
    });
  }

  async function tryHttp(path, body) {
    if (window.location.hostname.endsWith('github.io')) {
      return { unavailable: true };
    }
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const ct = res.headers.get('content-type') || '';
    if (res.status === 404 || res.status === 405 || res.status === 501 || !ct.includes('application/json')) {
      return { unavailable: true };
    }
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
    return { unavailable: false, data: json };
  }

  function broadcastState() {
    if (!isHost || !roomState) return;
    const now = Date.now();
    for (const [pid, p] of Object.entries(roomState.players)) {
      if (pid !== myId && now - (p._seen || now) > 15000) {
        delete roomState.players[pid];
        const c = clientConns.get(pid);
        if (c) {
          c.close();
          clientConns.delete(pid);
        }
      }
    }
    const packet = { type: 'state', state: roomState };
    for (const conn of clientConns.values()) {
      if (conn.open) conn.send(packet);
    }
  }

  function createP2PHost(name, color) {
    return new Promise((resolve, reject) => {
      const code = makeCode();
      const pid = `p_${Math.floor(10000 + Math.random() * 89999)}`;
      const p = new window.Peer(`harborlight-${code}`);

      const timer = setTimeout(() => reject(new Error('P2P signaling timeout')), 10000);

      p.on('open', () => {
        clearTimeout(timer);
        transport = 'p2p';
        peer = p;
        isHost = true;
        roomCode = code;
        myId = pid;
        roomState = {
          players: {
            [pid]: {
              id: pid,
              name,
              color,
              x: 0,
              y: 1.5,
              z: 14.5,
              yaw: Math.PI,
              speed: 0,
              grounded: true,
              sprinting: false,
              fragment: '',
              isIncomplete: false,
              _seen: Date.now(),
            },
          },
          collectedClues: [],
          notes: [],
          chat: [{ sender: 'SYSTEM', text: `${name} opened room ${code} (P2P).` }],
          verdict: null,
        };
        assignFragments(roomState.players);

        p.on('connection', (conn) => {
          let peerPid = null;
          conn.on('data', (msg) => {
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'join') {
              if (Object.keys(roomState.players).length >= 6) {
                conn.send({ type: 'error', error: 'Room is full (max 6 players)' });
                return;
              }
              peerPid = `p_${Math.floor(10000 + Math.random() * 89999)}`;
              const pName = String(msg.name || 'Explorer').slice(0, 18);
              const pColor = String(msg.color || '#2563eb');
              const offset = (Object.keys(roomState.players).length - 1) * 1.6;
              roomState.players[peerPid] = {
                id: peerPid,
                name: pName,
                color: pColor,
                x: offset,
                y: 1.5,
                z: 15.5,
                yaw: Math.PI,
                speed: 0,
                grounded: true,
                sprinting: false,
                fragment: '',
                isIncomplete: false,
                _seen: Date.now(),
              };
              assignFragments(roomState.players);
              roomState.chat.push({ sender: 'SYSTEM', text: `${pName} joined the harbor.` });
              clientConns.set(peerPid, conn);
              conn.send({ type: 'joined', playerId: peerPid, state: roomState });
              broadcastState();
            } else if (msg.type === 'sync' && peerPid && roomState.players[peerPid]) {
              const target = roomState.players[peerPid];
              target.x = msg.x;
              target.y = msg.y;
              target.z = msg.z;
              target.yaw = msg.yaw;
              target.speed = msg.speed;
              target.grounded = msg.grounded;
              target.sprinting = msg.sprinting;
              target._seen = Date.now();
            } else if (msg.type === 'collect') {
              if (msg.clueId >= 0 && !roomState.collectedClues.includes(msg.clueId)) {
                roomState.collectedClues.push(msg.clueId);
                if (msg.note && !roomState.notes.includes(msg.note)) roomState.notes.push(msg.note);
                roomState.chat.push({ sender: 'CLUE', text: `${msg.sender} found evidence: ${msg.note}` });
                broadcastState();
              }
            } else if (msg.type === 'chat') {
              const txt = String(msg.text || '').trim().slice(0, 180);
              if (txt) {
                roomState.chat.push({ sender: msg.sender || 'Explorer', text: txt });
                if (roomState.chat.length > 35) roomState.chat.shift();
                broadcastState();
              }
            } else if (msg.type === 'verdict') {
              const solved = msg.guess === 'Dr. Vance (Cyan)';
              roomState.verdict = { guess: msg.guess, by: msg.sender, solved };
              roomState.chat.push({
                sender: 'CASE',
                text: solved
                  ? `${msg.sender} SOLVED THE CASE (${msg.guess})!`
                  : `${msg.sender} named ${msg.guess} — alibi held up.`,
              });
              broadcastState();
            }
          });
          conn.on('close', () => {
            if (peerPid) {
              delete roomState.players[peerPid];
              clientConns.delete(peerPid);
              broadcastState();
            }
          });
        });

        resolve({ code, playerId: pid });
      });

      p.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function joinP2PRoom(code, name, color) {
    return new Promise((resolve, reject) => {
      const p = new window.Peer();
      const timer = setTimeout(() => reject(new Error('Could not reach room host (timeout)')), 10000);

      p.on('open', () => {
        const conn = p.connect(`harborlight-${code}`, { reliable: true });
        conn.on('open', () => {
          conn.send({ type: 'join', name, color });
        });
        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'error') {
            clearTimeout(timer);
            reject(new Error(msg.error));
          } else if (msg.type === 'joined') {
            clearTimeout(timer);
            transport = 'p2p';
            peer = p;
            isHost = false;
            hostConn = conn;
            roomCode = code;
            myId = msg.playerId;
            roomState = msg.state;
            resolve({ code, playerId: msg.playerId });
          } else if (msg.type === 'state') {
            roomState = msg.state;
          }
        });
        conn.on('error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });

      p.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  async function createRoom(name, color) {
    try {
      const httpRes = await tryHttp('/api/create', { name, color });
      if (!httpRes.unavailable) {
        transport = 'http';
        roomCode = httpRes.data.code;
        myId = httpRes.data.playerId;
        return httpRes.data;
      }
    } catch {
      // Fall through to P2P
    }
    return createP2PHost(name, color);
  }

  async function joinRoom(code, name, color) {
    const cleanCode = code.toUpperCase();
    try {
      const httpRes = await tryHttp('/api/join', { code: cleanCode, name, color });
      if (!httpRes.unavailable) {
        transport = 'http';
        roomCode = httpRes.data.code;
        myId = httpRes.data.playerId;
        return httpRes.data;
      }
    } catch (err) {
      if (!/404|405|Failed to fetch/i.test(err.message)) {
        throw err;
      }
    }
    return joinP2PRoom(cleanCode, name, color);
  }

  async function sync(payload) {
    if (transport === 'http') {
      const res = await tryHttp('/api/sync', { code: roomCode, playerId: myId, ...payload });
      return res.data;
    }
    if (transport === 'p2p') {
      if (isHost && roomState?.players[myId]) {
        const me = roomState.players[myId];
        me.x = payload.x;
        me.y = payload.y;
        me.z = payload.z;
        me.yaw = payload.yaw;
        me.speed = payload.speed;
        me.grounded = payload.grounded;
        me.sprinting = payload.sprinting;
        me._seen = Date.now();
        broadcastState();
      } else if (hostConn?.open) {
        hostConn.send({ type: 'sync', ...payload });
      }
      return roomState;
    }
    return null;
  }

  async function collect(clueId, note, sender) {
    if (transport === 'http') {
      await tryHttp('/api/collect', { code: roomCode, clueId, note, sender });
    } else if (transport === 'p2p') {
      if (isHost && roomState) {
        if (!roomState.collectedClues.includes(clueId)) {
          roomState.collectedClues.push(clueId);
          if (note && !roomState.notes.includes(note)) roomState.notes.push(note);
          roomState.chat.push({ sender: 'CLUE', text: `${sender} found evidence: ${note}` });
          broadcastState();
        }
      } else if (hostConn?.open) {
        hostConn.send({ type: 'collect', clueId, note, sender });
      }
    }
  }

  async function sendChat(sender, text) {
    if (transport === 'http') {
      await tryHttp('/api/chat', { code: roomCode, sender, text });
    } else if (transport === 'p2p' && text.trim()) {
      if (isHost && roomState) {
        roomState.chat.push({ sender, text: text.trim().slice(0, 180) });
        if (roomState.chat.length > 35) roomState.chat.shift();
        broadcastState();
      } else if (hostConn?.open) {
        hostConn.send({ type: 'chat', sender, text });
      }
    }
  }

  async function sendVerdict(guess, sender) {
    if (transport === 'http') {
      await tryHttp('/api/verdict', { code: roomCode, guess, sender });
    } else if (transport === 'p2p') {
      if (isHost && roomState) {
        const solved = guess === 'Dr. Vance (Cyan)';
        roomState.verdict = { guess, by: sender, solved };
        roomState.chat.push({
          sender: 'CASE',
          text: solved ? `${sender} SOLVED THE CASE (${guess})!` : `${sender} named ${guess} — alibi held up.`,
        });
        broadcastState();
      } else if (hostConn?.open) {
        hostConn.send({ type: 'verdict', guess, sender });
      }
    }
  }

  return { createRoom, joinRoom, sync, collect, sendChat, sendVerdict };
})();
