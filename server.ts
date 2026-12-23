import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { CHARACTER_CATALOG } from './src/shared/characters.ts';
import {
  DOORS,
  MAP_HALF_D,
  MAP_HALF_W,
  PLAYER_RADIUS,
  ROOM_ZONES,
  SPAWN_POINTS,
  TASK_SPOTS,
  BREAKER_POS,
} from './src/shared/mapData.ts';
import type {
  ClientMessage,
  DoorState,
  EndGameSummary,
  GameAnnouncement,
  GamePhase,
  KillerSabotageAction,
  PlayerPublicState,
  Role,
  RoomSettings,
  RoomSnapshot,
  RoomSummary,
  ServerMessage,
  TaskState,
} from './src/shared/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface ServerPlayer extends PlayerPublicState {
  ws: WebSocket;
  role: Role;
  killCooldownUntil: number;
  arrestCooldownUntil: number;
}

interface ServerRoom {
  code: string;
  name: string;
  hostId: string;
  phase: GamePhase;
  settings: RoomSettings;
  players: Map<string, ServerPlayer>;
  doors: Map<string, DoorState>;
  tasks: Map<string, TaskState>;
  lightsOn: boolean;
  breakerSabotageAt: number;
  sabotageCooldownUntil: number;
  lockCooldownUntil: number;
  distractionCooldownUntil: number;
  boostCooldownUntil: number;
  activeDistraction: { id: string; roomId: string; x: number; z: number; endsAt: number } | null;
  announcements: GameAnnouncement[];
  endSummary: EndGameSummary | null;
  startedAt: number;
  wrongArrests: number;
  maxWrongArrests: number;
}

const DEFAULT_SETTINGS: RoomSettings = {
  maxPlayers: 10,
  killerCount: 1,
  doorLockSeconds: 10,
  taskTarget: 8,
  voiceEcho: true,
  moveSpeed: 4.6,
  sprintSpeed: 6.9,
};

const rooms = new Map<string, ServerRoom>();
const clientToRoom = new Map<string, string>();
const clientSockets = new Map<string, WebSocket>();

function safeSend(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pickUniqueCharacter(room: ServerRoom): number {
  const used = new Set(Array.from(room.players.values()).map((p) => p.characterId));
  const available = CHARACTER_CATALOG.map((c) => c.id).filter((id) => !used.has(id));
  if (available.length > 0) {
    return available[Math.floor(Math.random() * available.length)];
  }
  return Math.floor(Math.random() * CHARACTER_CATALOG.length);
}

function createInitialDoors(): Map<string, DoorState> {
  const map = new Map<string, DoorState>();
  for (const d of DOORS) {
    map.set(d.id, { id: d.id, isOpen: false, lockedUntil: 0 });
  }
  return map;
}

function createInitialTasks(targetCount: number): Map<string, TaskState> {
  const map = new Map<string, TaskState>();
  const picked = shuffle(TASK_SPOTS).slice(0, Math.min(targetCount, TASK_SPOTS.length));
  for (const t of picked) {
    map.set(t.id, {
      id: t.id,
      roomId: t.roomId,
      roomName: t.roomName,
      label: t.label,
      kind: t.kind,
      completed: false,
    });
  }
  return map;
}

function buildPublicPlayer(p: ServerPlayer): PlayerPublicState {
  return {
    id: p.id,
    telegramId: p.telegramId,
    name: p.name,
    characterId: p.characterId,
    ready: p.ready,
    isHost: p.isHost,
    alive: p.alive,
    arrested: p.arrested,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    moving: p.moving,
    sprinting: p.sprinting,
    grounded: p.grounded,
    speaking: p.speaking,
    micMuted: p.micMuted,
    flashlightOn: p.flashlightOn,
    speedBoostUntil: p.speedBoostUntil,
  };
}

function buildSnapshot(room: ServerRoom): RoomSnapshot {
  const tasks = Array.from(room.tasks.values());
  const tasksCompleted = tasks.filter((t) => t.completed).length;
  const now = Date.now();
  // Prune expired announcements
  room.announcements = room.announcements.filter((a) => now < a.createdAt + a.durationMs + 2000);
  const activeDistraction =
    room.activeDistraction && room.activeDistraction.endsAt > now ? room.activeDistraction : null;
  if (!activeDistraction) {
    room.activeDistraction = null;
  }

  return {
    code: room.code,
    name: room.name,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    players: Array.from(room.players.values()).map(buildPublicPlayer),
    doors: Array.from(room.doors.values()),
    tasks,
    lightsOn: room.lightsOn,
    breakerSabotageAt: room.breakerSabotageAt,
    sabotageCooldownUntil: room.sabotageCooldownUntil,
    lockCooldownUntil: room.lockCooldownUntil,
    distractionCooldownUntil: room.distractionCooldownUntil,
    boostCooldownUntil: room.boostCooldownUntil,
    activeDistraction,
    announcements: room.announcements,
    endSummary: room.endSummary,
    tasksCompleted,
    tasksTotal: tasks.length,
    startedAt: room.startedAt,
    wrongArrests: room.wrongArrests,
    maxWrongArrests: room.maxWrongArrests,
  };
}

function broadcastRoomState(room: ServerRoom) {
  const snapshot = buildSnapshot(room);
  const payload: ServerMessage = { type: 'room:state', room: snapshot };
  for (const p of room.players.values()) {
    safeSend(p.ws, payload);
  }
}

function broadcastToRoom(room: ServerRoom, msg: ServerMessage, excludeId?: string) {
  for (const p of room.players.values()) {
    if (p.id !== excludeId) safeSend(p.ws, msg);
  }
}

function pushAnnouncement(
  room: ServerRoom,
  text: string,
  tone: GameAnnouncement['tone'],
  durationMs = 5000,
) {
  const announcement: GameAnnouncement = {
    id: crypto.randomUUID(),
    text,
    tone,
    createdAt: Date.now(),
    durationMs,
  };
  room.announcements.push(announcement);
  if (room.announcements.length > 6) {
    room.announcements = room.announcements.slice(-6);
  }
  broadcastToRoom(room, { type: 'announcement', announcement });
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    const host = room.players.get(room.hostId);
    list.push({
      code: room.code,
      name: room.name,
      hostName: host?.name ?? 'Kurucu',
      playerCount: room.players.size,
      maxPlayers: room.settings.maxPlayers,
      killerCount: room.settings.killerCount,
      phase: room.phase,
    });
  }
  return list.sort((a, b) => b.playerCount - a.playerCount);
}

function broadcastRoomList() {
  const msg: ServerMessage = { type: 'rooms:updated', rooms: getRoomSummaries() };
  for (const [id, ws] of clientSockets.entries()) {
    if (!clientToRoom.has(id)) {
      safeSend(ws, msg);
    }
  }
}

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

function finishGame(room: ServerRoom, winner: 'humans' | 'killers', reason: string) {
  room.phase = 'ended';
  room.lightsOn = true;
  room.activeDistraction = null;
  room.endSummary = {
    winner,
    reason,
    roles: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      characterId: p.characterId,
      alive: p.alive,
      arrested: p.arrested,
    })),
  };
  pushAnnouncement(
    room,
    winner === 'humans' ? `İnsanlar Kazandı — ${reason}` : `Katiller Kazandı — ${reason}`,
    winner === 'humans' ? 'success' : 'danger',
    8000,
  );
  broadcastRoomState(room);
  broadcastRoomList();
}

function checkWinConditions(room: ServerRoom) {
  if (room.phase !== 'playing') return;
  const players = Array.from(room.players.values());

  const freeKillers = players.filter((p) => p.role === 'killer' && p.alive && !p.arrested);
  if (freeKillers.length === 0) {
    finishGame(room, 'humans', 'Tüm katiller etkisiz hale getirildi!');
    return;
  }

  const policeAlive = players.some((p) => p.role === 'police' && p.alive);
  if (players.some((p) => p.role === 'police') && !policeAlive) {
    finishGame(room, 'humans', 'Katil polisi öldürdü! İnsanlar kazandı.');
    return;
  }

  const aliveInnocents = players.filter(
    (p) => p.role !== 'killer' && p.role !== 'police' && p.alive && !p.arrested,
  );
  const allNonKillerAlive = players.filter((p) => p.role !== 'killer' && p.alive && !p.arrested);
  if (aliveInnocents.length === 0 && players.length >= 3) {
    finishGame(room, 'killers', 'Tüm işçiler ve usta ortadan kaldırıldı!');
    return;
  }
  if (allNonKillerAlive.length === 0) {
    finishGame(room, 'killers', 'Evde hayatta kalan kimse kalmadı!');
    return;
  }

  const tasks = Array.from(room.tasks.values());
  if (tasks.length > 0 && tasks.every((t) => t.completed)) {
    finishGame(room, 'humans', 'Tüm ev görevleri tamamlandı!');
  }
}

function assignRolesAndStart(room: ServerRoom) {
  const players = shuffle(Array.from(room.players.values()));
  if (players.length < 2) {
    const host = room.players.get(room.hostId);
    if (host) {
      safeSend(host.ws, {
        type: 'error',
        message: 'Oyunu başlatmak için en az 2 gerçek oyuncu gerekli. Tek başına gezmek için Deneme Modunu kullanın.',
      });
    }
    return;
  }

  const desiredKillers =
    room.settings.killerCount === 2 && players.length >= 4 ? 2 : 1;

  // Reset characters uniquely on each new game for variety
  const charDeck = shuffle(CHARACTER_CATALOG.map((c) => c.id));
  const spawns = shuffle(SPAWN_POINTS);

  players.forEach((p, idx) => {
    p.characterId = charDeck[idx % charDeck.length];
    p.alive = true;
    p.arrested = false;
    p.ready = true;
    p.killCooldownUntil = Date.now() + 8000;
    p.arrestCooldownUntil = Date.now() + 5000;
    p.speedBoostUntil = 0;
    const sp = spawns[idx % spawns.length];
    p.x = sp.x;
    p.y = 0;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.moving = false;
    p.sprinting = false;
    p.grounded = true;

    if (idx < desiredKillers) {
      p.role = 'killer';
    } else if (idx === desiredKillers) {
      p.role = 'police';
    } else if (idx === desiredKillers + 1 && players.length >= 3) {
      p.role = 'usta';
    } else {
      p.role = 'worker';
    }
  });

  room.phase = 'playing';
  room.doors = createInitialDoors();
  room.tasks = createInitialTasks(room.settings.taskTarget);
  room.lightsOn = true;
  room.breakerSabotageAt = 0;
  room.sabotageCooldownUntil = 0;
  room.lockCooldownUntil = 0;
  room.distractionCooldownUntil = 0;
  room.boostCooldownUntil = 0;
  room.activeDistraction = null;
  room.announcements = [];
  room.endSummary = null;
  room.startedAt = Date.now();
  room.wrongArrests = 0;
  room.maxWrongArrests = players.length >= 6 ? 2 : 1;

  // Send secret role privately to each player
  for (const p of players) {
    safeSend(p.ws, { type: 'role:assigned', role: p.role });
  }

  pushAnnouncement(
    room,
    'Oyun başladı! Rolünü kimseye belli etme, sesini kısık tut.',
    'info',
    4500,
  );
  broadcastRoomState(room);
  broadcastRoomList();
}

function leaveCurrentRoom(clientId: string) {
  const code = clientToRoom.get(clientId);
  if (!code) return;
  clientToRoom.delete(clientId);

  const room = rooms.get(code);
  if (!room) return;
  const leaving = room.players.get(clientId);
  room.players.delete(clientId);

  if (room.players.size === 0) {
    rooms.delete(code);
    broadcastRoomList();
    return;
  }

  if (room.hostId === clientId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
    }
  }

  if (leaving && room.phase === 'playing') {
    pushAnnouncement(room, `${leaving.name} odadan ayrıldı.`, 'warning', 3500);
    checkWinConditions(room);
  }

  broadcastRoomState(room);
  broadcastRoomList();
}

function sanitizeName(raw: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned || 'Oyuncu';
}

function clampSettings(input?: Partial<RoomSettings>, current?: RoomSettings): RoomSettings {
  const base = current ?? DEFAULT_SETTINGS;
  return {
    maxPlayers: Math.max(4, Math.min(12, Number(input?.maxPlayers ?? base.maxPlayers) || 10)),
    killerCount: input?.killerCount === 2 ? 2 : input?.killerCount === 1 ? 1 : base.killerCount,
    doorLockSeconds: Math.max(5, Math.min(20, Number(input?.doorLockSeconds ?? base.doorLockSeconds) || 10)),
    taskTarget: Math.max(4, Math.min(TASK_SPOTS.length, Number(input?.taskTarget ?? base.taskTarget) || 8)),
    voiceEcho: typeof input?.voiceEcho === 'boolean' ? input.voiceEcho : base.voiceEcho,
    moveSpeed: Math.max(3.6, Math.min(6.0, Number(input?.moveSpeed ?? base.moveSpeed) || 4.6)),
    sprintSpeed: Math.max(5.5, Math.min(8.5, Number(input?.sprintSpeed ?? base.sprintSpeed) || 6.9)),
  };
}

function handleMessage(clientId: string, ws: WebSocket, raw: string) {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    return;
  }

  switch (msg.type) {
    case 'ping': {
      safeSend(ws, { type: 'pong', t: msg.t });
      return;
    }
    case 'rooms:list': {
      safeSend(ws, { type: 'rooms:updated', rooms: getRoomSummaries() });
      return;
    }
    case 'room:create': {
      leaveCurrentRoom(clientId);
      const code = generateRoomCode();
      const settings = clampSettings(msg.settings);
      const spawn = SPAWN_POINTS[0];
      const room: ServerRoom = {
        code,
        name: sanitizeName(msg.roomName || 'Sarı Ev Odası'),
        hostId: clientId,
        phase: 'lobby',
        settings,
        players: new Map(),
        doors: createInitialDoors(),
        tasks: createInitialTasks(settings.taskTarget),
        lightsOn: true,
        breakerSabotageAt: 0,
        sabotageCooldownUntil: 0,
        lockCooldownUntil: 0,
        distractionCooldownUntil: 0,
        boostCooldownUntil: 0,
        activeDistraction: null,
        announcements: [],
        endSummary: null,
        startedAt: 0,
        wrongArrests: 0,
        maxWrongArrests: 2,
      };
      const player: ServerPlayer = {
        id: clientId,
        telegramId: String(msg.telegramId || clientId).slice(0, 40),
        name: sanitizeName(msg.playerName),
        characterId: pickUniqueCharacter(room),
        ready: true,
        isHost: true,
        alive: true,
        arrested: false,
        x: spawn.x,
        y: 0,
        z: spawn.z,
        yaw: spawn.yaw,
        pitch: 0,
        moving: false,
        sprinting: false,
        grounded: true,
        speaking: false,
        micMuted: false,
        flashlightOn: false,
        speedBoostUntil: 0,
        ws,
        role: 'worker',
        killCooldownUntil: 0,
        arrestCooldownUntil: 0,
      };
      room.players.set(clientId, player);
      rooms.set(code, room);
      clientToRoom.set(clientId, code);
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }
    case 'room:join': {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        safeSend(ws, { type: 'error', message: 'Bu oda kodu bulunamadı.' });
        return;
      }
      if (room.players.size >= room.settings.maxPlayers) {
        safeSend(ws, { type: 'error', message: 'Oda dolu.' });
        return;
      }
      if (room.phase === 'playing') {
        safeSend(ws, { type: 'error', message: 'Oyun şu anda devam ediyor. Bitince katılabilirsiniz.' });
        return;
      }
      leaveCurrentRoom(clientId);
      const spawn = SPAWN_POINTS[room.players.size % SPAWN_POINTS.length];
      const player: ServerPlayer = {
        id: clientId,
        telegramId: String(msg.telegramId || clientId).slice(0, 40),
        name: sanitizeName(msg.playerName),
        characterId: pickUniqueCharacter(room),
        ready: false,
        isHost: false,
        alive: true,
        arrested: false,
        x: spawn.x,
        y: 0,
        z: spawn.z,
        yaw: spawn.yaw,
        pitch: 0,
        moving: false,
        sprinting: false,
        grounded: true,
        speaking: false,
        micMuted: false,
        flashlightOn: false,
        speedBoostUntil: 0,
        ws,
        role: 'worker',
        killCooldownUntil: 0,
        arrestCooldownUntil: 0,
      };
      room.players.set(clientId, player);
      clientToRoom.set(clientId, code);
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }
    case 'room:leave': {
      leaveCurrentRoom(clientId);
      safeSend(ws, { type: 'room:left' });
      safeSend(ws, { type: 'rooms:updated', rooms: getRoomSummaries() });
      return;
    }
    case 'room:ready': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const player = room?.players.get(clientId);
      if (!room || !player || room.phase !== 'lobby') return;
      player.ready = Boolean(msg.ready);
      broadcastRoomState(room);
      return;
    }
    case 'room:settings': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      if (!room || room.hostId !== clientId || room.phase !== 'lobby') return;
      room.settings = clampSettings(msg.settings, room.settings);
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }
    case 'game:start': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      if (!room || room.hostId !== clientId || room.phase === 'playing') return;
      assignRolesAndStart(room);
      return;
    }
    case 'game:return_lobby': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      if (!room || room.hostId !== clientId) return;
      room.phase = 'lobby';
      room.endSummary = null;
      room.lightsOn = true;
      room.activeDistraction = null;
      for (const p of room.players.values()) {
        p.alive = true;
        p.arrested = false;
        p.ready = p.isHost;
      }
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }
    case 'player:move': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const player = room?.players.get(clientId);
      if (!room || !player) return;

      const x = Math.max(-MAP_HALF_W + PLAYER_RADIUS, Math.min(MAP_HALF_W - PLAYER_RADIUS, Number(msg.x) || 0));
      const z = Math.max(-MAP_HALF_D + PLAYER_RADIUS, Math.min(MAP_HALF_D - PLAYER_RADIUS, Number(msg.z) || 0));
      const y = Math.max(0, Math.min(2.2, Number(msg.y) || 0));

      player.x = x;
      player.y = y;
      player.z = z;
      player.yaw = Number(msg.yaw) || 0;
      player.pitch = Math.max(-1.45, Math.min(1.45, Number(msg.pitch) || 0));
      player.moving = Boolean(msg.moving);
      player.sprinting = Boolean(msg.sprinting);
      player.grounded = Boolean(msg.grounded);
      player.flashlightOn = Boolean(msg.flashlightOn);

      broadcastToRoom(
        room,
        {
          type: 'player:moved',
          player: {
            id: player.id,
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            pitch: player.pitch,
            moving: player.moving,
            sprinting: player.sprinting,
            grounded: player.grounded,
            flashlightOn: player.flashlightOn,
            speedBoostUntil: player.speedBoostUntil,
          },
        },
        clientId,
      );
      return;
    }
    case 'player:mic': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const player = room?.players.get(clientId);
      if (!room || !player) return;
      player.micMuted = Boolean(msg.muted);
      player.speaking = !player.micMuted && Boolean(msg.speaking);
      broadcastToRoom(
        room,
        { type: 'player:mic', id: player.id, muted: player.micMuted, speaking: player.speaking },
        clientId,
      );
      return;
    }
    case 'door:toggle': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const player = room?.players.get(clientId);
      const doorDef = DOORS.find((d) => d.id === msg.doorId);
      const door = room?.doors.get(msg.doorId);
      if (!room || !player || !doorDef || !door || !player.alive) return;
      if (dist2D(player.x, player.z, doorDef.x, doorDef.z) > 3.2) return;
      if (Date.now() < door.lockedUntil) {
        const secs = Math.ceil((door.lockedUntil - Date.now()) / 1000);
        safeSend(ws, {
          type: 'action:feedback',
          ok: false,
          message: `Kapı kilitli! (${secs} sn)`,
        });
        return;
      }
      door.isOpen = !door.isOpen;
      broadcastToRoom(room, { type: 'door:updated', door: { ...door } });
      return;
    }
    case 'task:complete': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const player = room?.players.get(clientId);
      const taskDef = TASK_SPOTS.find((t) => t.id === msg.taskId);
      const task = room?.tasks.get(msg.taskId);
      if (!room || !player || !taskDef || !task || room.phase !== 'playing') return;
      if (!player.alive || player.arrested || player.role === 'killer') return;
      if (task.completed) return;
      if (dist2D(player.x, player.z, taskDef.x, taskDef.z) > 3.6) return;

      task.completed = true;
      task.completedBy = player.name;
      safeSend(ws, { type: 'action:feedback', ok: true, message: `Görev tamamlandı: ${task.label}` });
      broadcastRoomState(room);
      checkWinConditions(room);
      return;
    }
    case 'breaker:fix': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const player = room?.players.get(clientId);
      if (!room || !player || room.phase !== 'playing' || !player.alive || player.arrested) return;
      if (room.lightsOn) {
        safeSend(ws, { type: 'action:feedback', ok: false, message: 'Şartel zaten açık.' });
        return;
      }
      if (player.role !== 'usta') {
        safeSend(ws, {
          type: 'action:feedback',
          ok: false,
          message: 'Şarteli sadece Usta açabilir!',
        });
        return;
      }
      if (dist2D(player.x, player.z, BREAKER_POS.x, BREAKER_POS.z) > 3.4) {
        safeSend(ws, { type: 'action:feedback', ok: false, message: 'Şartele daha fazla yaklaş.' });
        return;
      }
      room.lightsOn = true;
      room.breakerSabotageAt = 0;
      pushAnnouncement(room, 'Usta şarteli açtı! Işıklar geri geldi.', 'success', 4500);
      broadcastRoomState(room);
      return;
    }
    case 'killer:kill': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const killer = room?.players.get(clientId);
      const target = room?.players.get(msg.targetId);
      if (!room || !killer || !target || room.phase !== 'playing') return;
      if (killer.role !== 'killer' || !killer.alive || killer.arrested) return;
      if (!target.alive || target.arrested || target.role === 'killer') return;
      if (Date.now() < killer.killCooldownUntil) {
        safeSend(ws, {
          type: 'action:feedback',
          ok: false,
          message: `Bekleme süresi: ${Math.ceil((killer.killCooldownUntil - Date.now()) / 1000)} sn`,
        });
        return;
      }
      if (dist2D(killer.x, killer.z, target.x, target.z) > 3.2) {
        safeSend(ws, { type: 'action:feedback', ok: false, message: 'Hedef çok uzakta.' });
        return;
      }

      killer.killCooldownUntil = Date.now() + 14000;
      target.alive = false;

      // Critical rule from user prompt: If Killer kills the Police, HUMANS WIN IMMEDIATELY!
      if (target.role === 'police') {
        finishGame(room, 'humans', `Katil polisi (${target.name}) öldürdü!`);
        return;
      }

      safeSend(ws, {
        type: 'action:feedback',
        ok: true,
        message: `${target.name} etkisiz hale getirildi.`,
        cooldownMs: 14000,
      });
      pushAnnouncement(room, 'Evde biri sessizce yere yığıldı...', 'danger', 4500);
      broadcastRoomState(room);
      checkWinConditions(room);
      return;
    }
    case 'killer:sabotage': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const killer = room?.players.get(clientId);
      if (!room || !killer || room.phase !== 'playing') return;
      if (killer.role !== 'killer' || !killer.alive || killer.arrested) return;

      const now = Date.now();
      const action: KillerSabotageAction = msg.action;

      if (action === 'lights_off') {
        if (!room.lightsOn) {
          safeSend(ws, { type: 'action:feedback', ok: false, message: 'Işıklar zaten kapalı.' });
          return;
        }
        if (now < room.sabotageCooldownUntil) {
          safeSend(ws, { type: 'action:feedback', ok: false, message: 'Şartel sabotajı hazırlanıyor.' });
          return;
        }
        room.lightsOn = false;
        room.breakerSabotageAt = now;
        room.sabotageCooldownUntil = now + 40000;
        pushAnnouncement(
          room,
          'Şartel indirildi! Işıkları sadece Usta açabilir.',
          'danger',
          5500,
        );
        broadcastRoomState(room);
        return;
      }

      if (action === 'lock_doors') {
        if (now < room.lockCooldownUntil) {
          safeSend(ws, { type: 'action:feedback', ok: false, message: 'Kapı kilidi hazırlanıyor.' });
          return;
        }
        const lockMs = room.settings.doorLockSeconds * 1000;
        const until = now + lockMs;
        for (const door of room.doors.values()) {
          door.isOpen = false;
          door.lockedUntil = until;
        }
        room.lockCooldownUntil = now + 30000;
        pushAnnouncement(
          room,
          `Tüm oda kapıları ${room.settings.doorLockSeconds} saniyeliğine kilitlendi!`,
          'warning',
          5000,
        );
        broadcastRoomState(room);
        return;
      }

      if (action === 'distraction') {
        if (now < room.distractionCooldownUntil) {
          safeSend(ws, { type: 'action:feedback', ok: false, message: 'Alarm hazırlanıyor.' });
          return;
        }
        const rz = ROOM_ZONES[Math.floor(Math.random() * ROOM_ZONES.length)];
        room.activeDistraction = {
          id: crypto.randomUUID(),
          roomId: rz.id,
          x: (rz.minX + rz.maxX) / 2,
          z: (rz.minZ + rz.maxZ) / 2,
          endsAt: now + 8000,
        };
        room.distractionCooldownUntil = now + 26000;
        pushAnnouncement(room, `${rz.name} tarafından garip bir alarm sesi geliyor!`, 'warning', 4500);
        broadcastRoomState(room);
        return;
      }

      if (action === 'shadow_step') {
        if (now < room.boostCooldownUntil) {
          safeSend(ws, { type: 'action:feedback', ok: false, message: 'Hız hamlesi hazırlanıyor.' });
          return;
        }
        killer.speedBoostUntil = now + 6000;
        room.boostCooldownUntil = now + 24000;
        safeSend(ws, { type: 'action:feedback', ok: true, message: '6 saniye hızlı ve sessiz adım!' });
        broadcastRoomState(room);
        return;
      }
      return;
    }
    case 'police:arrest': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const police = room?.players.get(clientId);
      const target = room?.players.get(msg.targetId);
      if (!room || !police || !target || room.phase !== 'playing') return;
      if (police.role !== 'police' || !police.alive || police.arrested) return;
      if (!target.alive || target.arrested || target.id === police.id) return;
      if (Date.now() < police.arrestCooldownUntil) {
        safeSend(ws, {
          type: 'action:feedback',
          ok: false,
          message: `Bekleme süresi: ${Math.ceil((police.arrestCooldownUntil - Date.now()) / 1000)} sn`,
        });
        return;
      }
      if (dist2D(police.x, police.z, target.x, target.z) > 3.5) {
        safeSend(ws, { type: 'action:feedback', ok: false, message: 'Şüpheliye daha fazla yaklaş.' });
        return;
      }

      police.arrestCooldownUntil = Date.now() + 9000;

      if (target.role === 'killer') {
        target.arrested = true;
        target.alive = false;
        const remainingKillers = Array.from(room.players.values()).filter(
          (p) => p.role === 'killer' && p.alive && !p.arrested,
        ).length;
        if (remainingKillers === 0) {
          finishGame(room, 'humans', `Polis ${target.name} adlı katili tutukladı!`);
          return;
        }
        pushAnnouncement(
          room,
          `Polis ${target.name} adlı kişiyi tutukladı — KATİL ÇIKTI! Kalan: ${remainingKillers}`,
          'success',
          6000,
        );
        broadcastRoomState(room);
        return;
      }

      // Wrong arrest! Mid-screen announcement exactly as requested by user
      room.wrongArrests += 1;
      pushAnnouncement(
        room,
        `Polis ${target.name} adlı kişiyi tutukladı ama katil değilmiş!`,
        'warning',
        6000,
      );
      if (room.wrongArrests >= room.maxWrongArrests) {
        finishGame(
          room,
          'killers',
          `Polis masum birini (${target.name}) tutuklayarak hata yaptı!`,
        );
        return;
      }
      broadcastRoomState(room);
      return;
    }
    case 'rtc:signal': {
      const room = rooms.get(clientToRoom.get(clientId) || '');
      const target = room?.players.get(msg.targetId);
      if (!room || !target) return;
      safeSend(target.ws, { type: 'rtc:signal', fromId: clientId, payload: msg.payload });
      return;
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // CORS enabled so GitHub Pages frontend can talk to Render backend seamlessly
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: rooms.size,
      players: clientSockets.size,
      uptime: Math.floor(process.uptime()),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID();
    clientSockets.set(clientId, ws);

    safeSend(ws, { type: 'welcome', clientId });
    safeSend(ws, { type: 'rooms:updated', rooms: getRoomSummaries() });

    ws.on('message', (data) => {
      handleMessage(clientId, ws, data.toString());
    });

    ws.on('close', () => {
      leaveCurrentRoom(clientId);
      clientSockets.delete(clientId);
    });

    ws.on('error', () => {
      leaveCurrentRoom(clientId);
      clientSockets.delete(clientId);
    });
  });

  // Dev Vite middleware or production static files
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, IS_PROD && fs.existsSync(path.resolve(__dirname, '../dist')) ? '../dist' : 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sari Koridor server listening on http://0.0.0.0:${PORT} (ws://0.0.0.0:${PORT}/ws)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
