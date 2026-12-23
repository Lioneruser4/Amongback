export type Role = 'killer' | 'police' | 'usta' | 'worker';

export type GamePhase = 'lobby' | 'playing' | 'ended';

export type TaskKind =
  | 'boxes'
  | 'trash'
  | 'wires'
  | 'books'
  | 'spill'
  | 'pressure'
  | 'painting'
  | 'files'
  | 'breaker_check'
  | 'console';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RoomSettings {
  maxPlayers: number; // 4..12
  killerCount: 1 | 2;
  doorLockSeconds: number; // default 10
  taskTarget: number; // default 8
  voiceEcho: boolean; // default true
  moveSpeed: number; // default 4.6
  sprintSpeed: number; // default 6.8
}

export interface PlayerPublicState {
  id: string;
  telegramId: string;
  name: string;
  characterId: number;
  ready: boolean;
  isHost: boolean;
  alive: boolean;
  arrested: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  moving: boolean;
  sprinting: boolean;
  grounded: boolean;
  speaking: boolean;
  micMuted: boolean;
  flashlightOn: boolean;
  speedBoostUntil: number;
}

export interface DoorState {
  id: string;
  isOpen: boolean;
  lockedUntil: number; // epoch ms
}

export interface TaskState {
  id: string;
  roomId: string;
  roomName: string;
  label: string;
  kind: TaskKind;
  completed: boolean;
  completedBy?: string;
}

export interface GameAnnouncement {
  id: string;
  text: string;
  tone: 'info' | 'warning' | 'danger' | 'success';
  createdAt: number;
  durationMs: number;
}

export interface DistractionEvent {
  id: string;
  roomId: string;
  x: number;
  z: number;
  endsAt: number;
}

export interface EndGameSummary {
  winner: 'humans' | 'killers';
  reason: string;
  roles: Array<{
    id: string;
    name: string;
    role: Role;
    characterId: number;
    alive: boolean;
    arrested: boolean;
  }>;
}

export interface RoomSummary {
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  killerCount: 1 | 2;
  phase: GamePhase;
}

export interface RoomSnapshot {
  code: string;
  name: string;
  hostId: string;
  phase: GamePhase;
  settings: RoomSettings;
  players: PlayerPublicState[];
  doors: DoorState[];
  tasks: TaskState[];
  lightsOn: boolean;
  breakerSabotageAt: number;
  sabotageCooldownUntil: number;
  lockCooldownUntil: number;
  distractionCooldownUntil: number;
  boostCooldownUntil: number;
  activeDistraction: DistractionEvent | null;
  announcements: GameAnnouncement[];
  endSummary: EndGameSummary | null;
  tasksCompleted: number;
  tasksTotal: number;
  startedAt: number;
  wrongArrests: number;
  maxWrongArrests: number;
}

export interface ClientPreferences {
  lookSensitivity: number; // 0.4 .. 2.5
  graphicsQuality: 'low' | 'medium' | 'high';
  sfxVolume: number; // 0 .. 1
  voiceVolume: number; // 0 .. 1.5
  masterVolume: number; // 0 .. 1
  showFps: boolean;
  invertY: boolean;
}

export type KillerSabotageAction = 'lights_off' | 'lock_doors' | 'distraction' | 'shadow_step';

// Client -> Server WebSocket messages
export type ClientMessage =
  | { type: 'rooms:list' }
  | {
      type: 'room:create';
      roomName: string;
      playerName: string;
      telegramId: string;
      settings?: Partial<RoomSettings>;
    }
  | {
      type: 'room:join';
      code: string;
      playerName: string;
      telegramId: string;
    }
  | { type: 'room:leave' }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'room:settings'; settings: Partial<RoomSettings> }
  | { type: 'game:start' }
  | { type: 'game:return_lobby' }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      moving: boolean;
      sprinting: boolean;
      grounded: boolean;
      flashlightOn: boolean;
    }
  | { type: 'player:mic'; muted: boolean; speaking: boolean }
  | { type: 'door:toggle'; doorId: string }
  | { type: 'task:complete'; taskId: string }
  | { type: 'breaker:fix' }
  | { type: 'police:arrest'; targetId: string }
  | { type: 'killer:kill'; targetId: string }
  | { type: 'killer:sabotage'; action: KillerSabotageAction }
  | { type: 'rtc:signal'; targetId: string; payload: unknown }
  | { type: 'ping'; t: number };

// Server -> Client WebSocket messages
export type ServerMessage =
  | { type: 'welcome'; clientId: string }
  | { type: 'rooms:updated'; rooms: RoomSummary[] }
  | { type: 'room:state'; room: RoomSnapshot }
  | { type: 'room:left' }
  | { type: 'role:assigned'; role: Role }
  | { type: 'player:moved'; player: Pick<PlayerPublicState, 'id' | 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'moving' | 'sprinting' | 'grounded' | 'flashlightOn' | 'speedBoostUntil'> }
  | { type: 'player:mic'; id: string; muted: boolean; speaking: boolean }
  | { type: 'door:updated'; door: DoorState }
  | { type: 'announcement'; announcement: GameAnnouncement }
  | { type: 'action:feedback'; ok: boolean; message: string; cooldownMs?: number }
  | { type: 'rtc:signal'; fromId: string; payload: unknown }
  | { type: 'error'; message: string }
  | { type: 'pong'; t: number };
