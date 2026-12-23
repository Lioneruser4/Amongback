import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  DoorOpen,
  Flashlight,
  Hand,
  KeyRound,
  LogOut,
  Maximize,
  Mic,
  MicOff,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Settings,
  Shield,
  Skull,
  Smartphone,
  Users,
  Wrench,
  Zap,
  ZapOff,
} from 'lucide-react';
import { SpatialAudioEngine } from './game/audioEngine.ts';
import { BackroomsEngine } from './game/BackroomsEngine.ts';
import type { NearbyContext } from './game/BackroomsEngine.ts';
import { KillerActionMenu } from './components/KillerActionMenu.tsx';
import { Joystick } from './components/Joystick.tsx';
import { Minimap } from './components/Minimap.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { TaskMiniGame } from './components/TaskMiniGame.tsx';
import { getCharacterById } from './shared/characters.ts';
import { DOORS, SPAWN_POINTS, TASK_SPOTS } from './shared/mapData.ts';
import type {
  ClientPreferences,
  DoorState,
  GameAnnouncement,
  KillerSabotageAction,
  Role,
  RoomSnapshot,
  RoomSummary,
  ServerMessage,
  TaskState,
} from './shared/types.ts';
import {
  enterLandscapeFullscreen,
  initTelegramIdentity,
  saveUserName,
} from './utils/telegram.ts';
import type { UserIdentity } from './utils/telegram.ts';
import { GameSocket } from './utils/wsClient.ts';

const LOBBY_HERO_IMG = '/src/assets/images/backrooms_lobby_hall_1798040843644.jpg';
const BREAKER_IMG = '/src/assets/images/backrooms_breaker_box_1798040842144.jpg';

const DEFAULT_PREFS: ClientPreferences = {
  lookSensitivity: 1.0,
  graphicsQuality: 'medium',
  sfxVolume: 0.85,
  voiceVolume: 1.15,
  masterVolume: 0.9,
  showFps: false,
  invertY: false,
};

function loadPrefs(): ClientPreferences {
  try {
    const raw = localStorage.getItem('sk_prefs');
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_PREFS;
}

const ROLE_INFO: Record<Role, { title: string; desc: string; color: string }> = {
  killer: {
    title: 'Katil',
    desc: 'İşçileri ve ustayı avla. Polisi öldürürsen insanlar kazanır! Eylem ile sabotaj yap.',
    color: 'text-red-300 border-red-400/40 bg-red-950/80',
  },
  police: {
    title: 'Polis',
    desc: 'Şüpheliyi yakala ve tutukla. Masumları yanlış tutuklamaktan kaçın.',
    color: 'text-sky-300 border-sky-400/40 bg-sky-950/80',
  },
  usta: {
    title: 'Usta',
    desc: 'Görevleri yap. Katil şarteli kapatırsa ışıkları SADECE sen açabilirsin.',
    color: 'text-amber-300 border-amber-400/40 bg-amber-950/80',
  },
  worker: {
    title: 'İşçi',
    desc: 'Evdeki tüm görevleri tamamla ve katilden uzak dur.',
    color: 'text-emerald-300 border-emerald-400/40 bg-emerald-950/80',
  },
};

export default function App() {
  const [identity, setIdentity] = useState<UserIdentity>(() => initTelegramIdentity());
  const [prefs, setPrefs] = useState<ClientPreferences>(() => loadPrefs());
  const [connected, setConnected] = useState(false);
  const [clientId, setClientId] = useState('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [myRole, setMyRole] = useState<Role>('worker');
  const [practiceMode, setPracticeMode] = useState(false);

  // Lobby form states
  const [roomNameInput, setRoomNameInput] = useState('Sarı Ev Odası');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [createKillers, setCreateKillers] = useState<1 | 2>(1);
  const [createMaxPlayers, setCreateMaxPlayers] = useState(10);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeTab, setActiveTab] = useState<'join' | 'create'>('join');

  // UI overlays & HUD states
  const [showSettings, setShowSettings] = useState(false);
  const [showKillerMenu, setShowKillerMenu] = useState(false);
  const [activeTask, setActiveTask] = useState<NearbyContext['task']>(null);
  const [banner, setBanner] = useState<GameAnnouncement | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(true);
  const [micActive, setMicActive] = useState(false);
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [sprintOn, setSprintOn] = useState(false);
  const [playerPosMini, setPlayerPosMini] = useState({ x: 0, z: 0 });
  const [nearby, setNearby] = useState<NearbyContext>({
    locationName: 'Ana Salon',
    door: null,
    task: null,
    breaker: null,
    playerTarget: null,
    fps: 60,
  });
  const [nowSec, setNowSec] = useState(() => Date.now());

  // Practice mode local state (no fake multiplayer players)
  const [practiceLightsOn, setPracticeLightsOn] = useState(true);
  const [practiceDoors, setPracticeDoors] = useState<DoorState[]>(() =>
    DOORS.map((d) => ({ id: d.id, isOpen: false, lockedUntil: 0 })),
  );
  const [practiceTasks, setPracticeTasks] = useState<TaskState[]>(() =>
    TASK_SPOTS.slice(0, 8).map((t) => ({
      id: t.id,
      roomId: t.roomId,
      roomName: t.roomName,
      label: t.label,
      kind: t.kind,
      completed: false,
    })),
  );

  // Refs for persistent WebGL/WebRTC/WS lifecycles
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BackroomsEngine | null>(null);
  const socketRef = useRef<GameSocket | null>(null);
  const audioRef = useRef<SpatialAudioEngine | null>(null);
  const prefsRef = useRef<ClientPreferences>(prefs);
  const practiceRef = useRef(practiceMode);
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastDistractionRef = useRef<string | null>(null);
  const clientIdRef = useRef('');

  prefsRef.current = prefs;
  practiceRef.current = practiceMode;
  clientIdRef.current = clientId;

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const showBanner = useCallback((a: GameAnnouncement) => {
    setBanner(a);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), a.durationMs || 5000);
  }, []);

  // Clock tick for cooldowns while playing
  useEffect(() => {
    if (room?.phase !== 'playing' && !practiceMode) return;
    const t = window.setInterval(() => setNowSec(Date.now()), 500);
    return () => clearInterval(t);
  }, [room?.phase, practiceMode]);

  // Initialize Spatial Audio Engine once
  useEffect(() => {
    const audio = new SpatialAudioEngine({
      sendSignal: (targetId, payload) => {
        socketRef.current?.send({ type: 'rtc:signal', targetId, payload });
      },
      onSpeakingChange: (muted, speaking) => {
        setMicMuted(muted);
        setMicActive(!muted);
        socketRef.current?.send({ type: 'player:mic', muted, speaking });
      },
      onPeerSpeakingChange: (peerId, speaking) => {
        engineRef.current?.updateRemoteMic(peerId, false, speaking);
      },
      onMicError: (msg) => showToast(msg),
    });
    audio.setVolumes(prefs.masterVolume, prefs.sfxVolume, prefs.voiceVolume);
    audioRef.current = audio;

    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, [showToast]);

  // Initialize WebSocket client once
  useEffect(() => {
    const socket = new GameSocket({
      onStatusChange: (isConn) => setConnected(isConn),
      onMessage: (msg: ServerMessage) => {
        switch (msg.type) {
          case 'welcome':
            setClientId(msg.clientId);
            clientIdRef.current = msg.clientId;
            break;
          case 'rooms:updated':
            setRooms(msg.rooms);
            break;
          case 'room:left':
            setRoom(null);
            setShowKillerMenu(false);
            setActiveTask(null);
            break;
          case 'role:assigned':
            setMyRole(msg.role);
            setShowKillerMenu(false);
            setActiveTask(null);
            audioRef.current?.playAlertSting(msg.role === 'killer');
            break;
          case 'room:state':
            setRoom(msg.room);
            audioRef.current?.setEchoEnabled(msg.room.settings.voiceEcho);
            // Trigger alarm sound on new distraction event
            if (
              msg.room.activeDistraction &&
              msg.room.activeDistraction.id !== lastDistractionRef.current
            ) {
              lastDistractionRef.current = msg.room.activeDistraction.id;
              audioRef.current?.playAlarmPing(
                msg.room.activeDistraction.x,
                msg.room.activeDistraction.z,
              );
            }
            // Connect WebRTC spatial audio peers inside the room
            if (clientIdRef.current) {
              const peerIds = msg.room.players
                .map((p) => p.id)
                .filter((id) => id !== clientIdRef.current);
              audioRef.current?.connectToPeers(clientIdRef.current, peerIds);
            }
            break;
          case 'player:moved':
            engineRef.current?.updateRemoteTransform(msg.player);
            break;
          case 'player:mic':
            engineRef.current?.updateRemoteMic(msg.id, msg.muted, msg.speaking);
            break;
          case 'door:updated':
            engineRef.current?.updateSingleDoor(msg.door);
            audioRef.current?.playDoorSound(msg.door.isOpen, Date.now() < msg.door.lockedUntil);
            setRoom((prev) =>
              prev
                ? {
                    ...prev,
                    doors: prev.doors.map((d) => (d.id === msg.door.id ? msg.door : d)),
                  }
                : null,
            );
            break;
          case 'announcement':
            showBanner(msg.announcement);
            audioRef.current?.playAlertSting(msg.announcement.tone === 'danger');
            break;
          case 'action:feedback':
            showToast(msg.message);
            if (msg.ok && msg.message.startsWith('Görev tamamlandı')) {
              audioRef.current?.playTaskSuccess();
            }
            break;
          case 'rtc:signal':
            audioRef.current?.handleSignal(msg.fromId, msg.payload);
            break;
          case 'error':
            showToast(msg.message);
            break;
        }
      },
    });
    socketRef.current = socket;

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [showBanner, showToast]);

  const in3DWorld = practiceMode || room?.phase === 'playing';

  // Mount / unmount Three.js Backrooms Engine when entering/exiting 3D gameplay
  useEffect(() => {
    if (!in3DWorld || !canvasHostRef.current || !audioRef.current) return;

    const engine = new BackroomsEngine({
      container: canvasHostRef.current,
      prefs: prefsRef.current,
      audio: audioRef.current,
      onMoveEmit: (payload) => {
        setPlayerPosMini({ x: payload.x, z: payload.z });
        if (!practiceRef.current) {
          socketRef.current?.send({ type: 'player:move', ...payload });
        }
      },
      onNearbyChange: (ctx) => setNearby(ctx),
    });

    const spawn = SPAWN_POINTS[0];
    if (practiceRef.current) {
      engine.teleportLocal(spawn.x, spawn.z, spawn.yaw);
      engine.setLocalRoleAndStatus({
        id: 'local',
        role: 'usta',
        alive: true,
        arrested: false,
      });
      engine.syncDoors(practiceDoors);
      engine.syncTasks(practiceTasks);
      engine.setLightsOn(practiceLightsOn);
    }

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [in3DWorld]);

  // Sync authoritative server room state to Three.js engine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !room || practiceMode) return;
    const me = room.players.find((p) => p.id === clientId);
    if (me) {
      engine.setLocalRoleAndStatus({
        id: me.id,
        role: myRole,
        alive: me.alive,
        arrested: me.arrested,
        moveSpeed: room.settings.moveSpeed,
        sprintSpeed: room.settings.sprintSpeed,
        speedBoostUntil: me.speedBoostUntil,
      });
    }
    engine.syncDoors(room.doors);
    engine.syncTasks(room.tasks);
    engine.setLightsOn(room.lightsOn);
    engine.syncRemotePlayers(room.players);
  }, [room, clientId, myRole, practiceMode]);

  // Teleport local player to server spawn once right when match starts
  const lastStartedRef = useRef<number>(0);
  useEffect(() => {
    if (!room || room.phase !== 'playing' || practiceMode) return;
    if (room.startedAt && room.startedAt !== lastStartedRef.current) {
      lastStartedRef.current = room.startedAt;
      const me = room.players.find((p) => p.id === clientId);
      if (me && engineRef.current) {
        engineRef.current.teleportLocal(me.x, me.z, me.yaw);
      }
      if (me) {
        showBanner({
          id: 'role_reveal',
          text: `Rolün: ${ROLE_INFO[myRole].title} — ${ROLE_INFO[myRole].desc}`,
          tone: myRole === 'killer' ? 'danger' : myRole === 'police' ? 'info' : 'warning',
          createdAt: Date.now(),
          durationMs: 6500,
        });
      }
    }
  }, [room, clientId, myRole, practiceMode, showBanner]);

  // Sync practice state to engine
  useEffect(() => {
    if (!practiceMode || !engineRef.current) return;
    engineRef.current.syncDoors(practiceDoors);
    engineRef.current.syncTasks(practiceTasks);
    engineRef.current.setLightsOn(practiceLightsOn);
  }, [practiceMode, practiceDoors, practiceTasks, practiceLightsOn]);

  // Update preferences dynamically
  useEffect(() => {
    engineRef.current?.updatePreferences(prefs);
    audioRef.current?.setVolumes(prefs.masterVolume, prefs.sfxVolume, prefs.voiceVolume);
  }, [prefs]);

  // Keyboard E shortcut for interaction
  useEffect(() => {
    if (!in3DWorld) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') {
        handleInteract();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleToggleMic = async () => {
    audioRef.current?.unlock();
    const on = await audioRef.current?.toggleMic();
    setMicActive(Boolean(on));
  };

  const handleInteract = () => {
    audioRef.current?.unlock();
    if (nearby.breaker?.near) {
      if (practiceMode) {
        if (!practiceLightsOn) {
          setPracticeLightsOn(true);
          showToast('Şartel açıldı! Işıklar geri geldi.');
        } else {
          showToast('Şartel zaten açık.');
        }
        return;
      }
      socketRef.current?.send({ type: 'breaker:fix' });
      return;
    }

    if (nearby.task && (practiceMode || myRole !== 'killer')) {
      setActiveTask(nearby.task);
      return;
    }

    if (nearby.door) {
      if (practiceMode) {
        setPracticeDoors((prev) =>
          prev.map((d) => {
            if (d.id !== nearby.door!.id) return d;
            if (Date.now() < d.lockedUntil) {
              showToast('Kapı kilitli!');
              audioRef.current?.playDoorSound(false, true);
              return d;
            }
            const nextOpen = !d.isOpen;
            audioRef.current?.playDoorSound(nextOpen, false);
            return { ...d, isOpen: nextOpen };
          }),
        );
        return;
      }
      socketRef.current?.send({ type: 'door:toggle', doorId: nearby.door.id });
    }
  };

  const handleTaskFinish = () => {
    if (!activeTask) return;
    if (practiceMode) {
      setPracticeTasks((prev) =>
        prev.map((t) => (t.id === activeTask.id ? { ...t, completed: true } : t)),
      );
      audioRef.current?.playTaskSuccess();
      showToast(`Görev tamamlandı: ${activeTask.label}`);
    } else {
      socketRef.current?.send({ type: 'task:complete', taskId: activeTask.id });
    }
    setActiveTask(null);
  };

  const handleKillerSabotage = (action: KillerSabotageAction) => {
    if (practiceMode) {
      if (action === 'lights_off') setPracticeLightsOn(false);
      if (action === 'lock_doors') {
        const until = Date.now() + 10000;
        setPracticeDoors((prev) => prev.map((d) => ({ ...d, isOpen: false, lockedUntil: until })));
        showBanner({
          id: 'p_lock',
          text: 'Tüm oda kapıları 10 saniyeliğine kilitlendi!',
          tone: 'warning',
          createdAt: Date.now(),
          durationMs: 4000,
        });
      }
      return;
    }
    socketRef.current?.send({ type: 'killer:sabotage', action });
  };

  const handleCreateRoom = () => {
    audioRef.current?.unlock();
    saveUserName(identity.name);
    socketRef.current?.send({
      type: 'room:create',
      roomName: roomNameInput.trim() || 'Sarı Ev Odası',
      playerName: identity.name,
      telegramId: identity.telegramId,
      settings: {
        maxPlayers: createMaxPlayers,
        killerCount: createKillers,
        doorLockSeconds: 10,
        taskTarget: 8,
        voiceEcho: true,
      },
    });
  };

  const handleJoinRoom = (code: string) => {
    audioRef.current?.unlock();
    saveUserName(identity.name);
    socketRef.current?.send({
      type: 'room:join',
      code: code.trim().toUpperCase(),
      playerName: identity.name,
      telegramId: identity.telegramId,
    });
  };

  const copyRoomCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const me = room?.players.find((p) => p.id === clientId);
  const effectiveLightsOn = practiceMode ? practiceLightsOn : (room?.lightsOn ?? true);
  const effectiveTasks = practiceMode ? practiceTasks : (room?.tasks ?? []);
  const tasksDone = effectiveTasks.filter((t) => t.completed).length;

  const sabotageCd = room ? Math.max(0, Math.ceil((room.sabotageCooldownUntil - nowSec) / 1000)) : 0;
  const lockCd = room ? Math.max(0, Math.ceil((room.lockCooldownUntil - nowSec) / 1000)) : 0;
  const distractionCd = room ? Math.max(0, Math.ceil((room.distractionCooldownUntil - nowSec) / 1000)) : 0;
  const boostCd = room ? Math.max(0, Math.ceil((room.boostCooldownUntil - nowSec) / 1000)) : 0;

  // ===================== VIEW 1: ACTIVE 3D GAMEPLAY =====================
  if (in3DWorld) {
    const roleMeta = ROLE_INFO[practiceMode ? 'usta' : myRole];
    return (
      <div className="relative w-full h-full bg-[#110f0a] overflow-hidden select-none touch-none">
        {/* Isolated WebGL mount container */}
        <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

        {/* Right-side invisible touch-look pad (supports simultaneous multi-touch with left joystick!) */}
        <div
          className="absolute top-0 bottom-0 left-1/3 right-0 z-10 touch-none"
          onPointerDown={(e) => {
            audioRef.current?.unlock();
            if (lookTouchRef.current) return;
            lookTouchRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!lookTouchRef.current || lookTouchRef.current.id !== e.pointerId) return;
            const dx = e.clientX - lookTouchRef.current.x;
            const dy = e.clientY - lookTouchRef.current.y;
            lookTouchRef.current.x = e.clientX;
            lookTouchRef.current.y = e.clientY;
            engineRef.current?.applyLookDelta(dx, dy);
          }}
          onPointerUp={(e) => {
            if (lookTouchRef.current?.id === e.pointerId) lookTouchRef.current = null;
          }}
          onPointerCancel={() => {
            lookTouchRef.current = null;
          }}
        />

        {/* Subtle center crosshair */}
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
          <div className="w-1.5 h-1.5 rounded-full bg-amber-100/75 ring-1 ring-black/60" />
        </div>

        {/* Top-left compact HUD: location, secret role, task count */}
        <div className="fixed top-3 left-3 z-20 flex flex-col gap-1.5 pointer-events-none max-w-[46vw]">
          <div className="px-3 py-1.5 rounded-lg bg-[#14110b]/85 border border-amber-200/20 flex items-center gap-2 text-xs">
            <span className="font-display font-bold text-amber-200 tracking-wide truncate">
              {nearby.locationName}
            </span>
            <span className="text-amber-100/40">·</span>
            <span className="font-mono-nums text-[#f3ecd8]/85 whitespace-nowrap">
              {tasksDone}/{effectiveTasks.length} görev
            </span>
            {prefs.showFps && (
              <>
                <span className="text-amber-100/40">·</span>
                <span className="font-mono-nums text-emerald-300">{nearby.fps} fps</span>
              </>
            )}
          </div>
          <div className={`px-3 py-1 rounded-lg border text-xs font-semibold w-fit ${roleMeta.color}`}>
            {practiceMode ? 'Deneme Modu (Usta)' : `Rol: ${roleMeta.title}`}
            {!effectiveLightsOn && (
              <span className="ml-2 text-red-200 font-normal">· Şartel Kapalı</span>
            )}
          </div>
        </div>

        {/* Top-right compact utility strip + minimap */}
        <div className="fixed top-3 right-3 z-20 flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            {/* Small Mic On/Off button */}
            <button
              onClick={handleToggleMic}
              aria-label={micMuted ? 'Mikrofonu Aç' : 'Mikrofonu Kapat'}
              className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors ${
                micActive && !micMuted
                  ? 'bg-emerald-600/90 border-emerald-300 text-white'
                  : 'bg-[#14110b]/85 border-amber-200/25 text-amber-100'
              }`}
            >
              {micActive && !micMuted ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                const on = engineRef.current?.toggleFlashlight();
                setFlashlightOn(Boolean(on));
              }}
              aria-label="Fener"
              className={`w-10 h-10 rounded-lg border flex items-center justify-center ${
                flashlightOn
                  ? 'bg-amber-400 border-amber-100 text-black'
                  : 'bg-[#14110b]/85 border-amber-200/25 text-amber-100'
              }`}
            >
              <Flashlight className="w-4 h-4" />
            </button>
            <button
              onClick={() => enterLandscapeFullscreen()}
              aria-label="Tam Ekran"
              className="w-10 h-10 rounded-lg bg-[#14110b]/85 border border-amber-200/25 text-amber-100 flex items-center justify-center"
            >
              <Maximize className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Ayarlar"
              className="w-10 h-10 rounded-lg bg-[#14110b]/85 border border-amber-200/25 text-amber-100 flex items-center justify-center"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                if (practiceMode) {
                  setPracticeMode(false);
                } else {
                  socketRef.current?.send({ type: 'room:leave' });
                }
              }}
              aria-label="Çık"
              className="w-10 h-10 rounded-lg bg-[#14110b]/85 border border-red-400/35 text-red-200 flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <Minimap
            playerX={playerPosMini.x}
            playerZ={playerPosMini.z}
            role={practiceMode ? 'usta' : myRole}
            lightsOn={effectiveLightsOn}
            tasks={effectiveTasks}
          />
        </div>

        {/* Mid-screen Critical Announcement Banner (Arrest / Blackout / Door Lock / Kill) */}
        {banner && (
          <div className="pointer-events-none fixed left-1/2 top-1/4 -translate-x-1/2 z-30 w-[90vw] max-w-lg">
            <div
              className={`px-5 py-3.5 rounded-xl border text-center font-display font-bold text-sm sm:text-base tracking-wide shadow-2xl ${
                banner.tone === 'danger'
                  ? 'bg-red-950/95 border-red-400/60 text-red-50'
                  : banner.tone === 'warning'
                    ? 'bg-amber-950/95 border-amber-400/60 text-amber-50'
                    : banner.tone === 'success'
                      ? 'bg-emerald-950/95 border-emerald-400/60 text-emerald-50'
                      : 'bg-[#1a1610]/95 border-amber-200/40 text-[#f7efd7]'
              }`}
            >
              {banner.text}
            </div>
          </div>
        )}

        {/* Toast feedback */}
        {toast && (
          <div className="pointer-events-none fixed left-1/2 bottom-28 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-black/85 border border-amber-200/25 text-xs text-amber-100 whitespace-nowrap">
            {toast}
          </div>
        )}

        {/* Eliminated notice */}
        {!practiceMode && me && !me.alive && (
          <div className="pointer-events-none fixed left-1/2 top-16 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-red-950/90 border border-red-400/50 text-xs font-semibold text-red-100">
            {me.arrested ? 'Tutuklandın — Oyunun bitmesini bekle.' : 'Etkisiz hale getirildin — İzleyici modundasın.'}
          </div>
        )}

        {/* Bottom-left Virtual Joystick */}
        <div className="fixed bottom-4 left-4 z-20 flex items-end gap-3">
          <Joystick
            size={112}
            onChange={(x, y) => engineRef.current?.setJoystick(x, y)}
          />
          <button
            onPointerDown={() => {
              setSprintOn(true);
              engineRef.current?.setSprintHeld(true);
            }}
            onPointerUp={() => {
              setSprintOn(false);
              engineRef.current?.setSprintHeld(false);
            }}
            onPointerLeave={() => {
              setSprintOn(false);
              engineRef.current?.setSprintHeld(false);
            }}
            onClick={() => {
              const next = !sprintOn;
              setSprintOn(next);
              engineRef.current?.setSprintHeld(next);
            }}
            className={`w-12 h-12 rounded-full border text-xs font-bold flex items-center justify-center transition-colors ${
              sprintOn
                ? 'bg-amber-400 border-amber-100 text-black'
                : 'bg-black/55 border-amber-200/25 text-amber-100'
            }`}
          >
            Koş
          </button>
        </div>

        {/* Bottom-right Action Buttons */}
        <div className="fixed bottom-4 right-4 z-20 flex flex-col items-end gap-2">
          {/* Practice mode solo sabotage test triggers */}
          {practiceMode && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPracticeLightsOn((v) => !v)}
                className="px-3 h-10 rounded-lg bg-[#1a1610]/90 border border-amber-200/30 text-xs font-semibold text-amber-200 flex items-center gap-1.5"
              >
                {practiceLightsOn ? <ZapOff className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
                <span>{practiceLightsOn ? 'Işık Kapat' : 'Işık Aç'}</span>
              </button>
              <button
                onClick={() => handleKillerSabotage('lock_doors')}
                className="px-3 h-10 rounded-lg bg-[#1a1610]/90 border border-red-400/35 text-xs font-semibold text-red-200"
              >
                10s Kilit
              </button>
            </div>
          )}

          {/* Contextual Door / Task / Breaker Interact Button */}
          {(nearby.breaker?.near || nearby.task || nearby.door) && (
            <button
              onClick={handleInteract}
              className="px-4 h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs tracking-wide flex items-center gap-2 shadow-lg"
            >
              {nearby.breaker?.near ? (
                <>
                  <Zap className="w-4 h-4" />
                  <span>{nearby.breaker.canFix ? 'Şarteli Aç' : 'Şartel (Sadece Usta)'}</span>
                </>
              ) : nearby.task ? (
                <>
                  <Wrench className="w-4 h-4" />
                  <span>{nearby.task.label}</span>
                </>
              ) : (
                <>
                  <DoorOpen className="w-4 h-4" />
                  <span>
                    {nearby.door!.lockedSecs > 0
                      ? `Kilitli (${nearby.door!.lockedSecs}s)`
                      : nearby.door!.isOpen
                        ? 'Kapıyı Kapat'
                        : 'Kapıyı Aç'}
                  </span>
                </>
              )}
            </button>
          )}

          <div className="flex items-center gap-2">
            {/* Killer Role Controls */}
            {!practiceMode && myRole === 'killer' && me?.alive && (
              <>
                <button
                  onClick={() => setShowKillerMenu(true)}
                  className="px-4 h-14 rounded-xl bg-red-900/90 border border-red-300/50 text-red-50 font-display font-bold text-xs flex items-center gap-1.5 shadow-lg"
                >
                  <ZapOff className="w-4 h-4" />
                  <span>Eylem</span>
                </button>
                <button
                  disabled={!nearby.playerTarget}
                  onClick={() => {
                    if (!nearby.playerTarget) return;
                    socketRef.current?.send({
                      type: 'killer:kill',
                      targetId: nearby.playerTarget.id,
                    });
                  }}
                  className={`px-4 h-14 rounded-xl border font-display font-bold text-xs flex items-center gap-1.5 ${
                    nearby.playerTarget
                      ? 'bg-red-600 border-red-200 text-white shadow-lg'
                      : 'bg-black/45 border-white/15 text-white/35'
                  }`}
                >
                  <Skull className="w-4 h-4" />
                  <span>{nearby.playerTarget ? `Öldür: ${nearby.playerTarget.name}` : 'Öldür'}</span>
                </button>
              </>
            )}

            {/* Police Arrest Control */}
            {!practiceMode && myRole === 'police' && me?.alive && (
              <button
                disabled={!nearby.playerTarget}
                onClick={() => {
                  if (!nearby.playerTarget) return;
                  socketRef.current?.send({
                    type: 'police:arrest',
                    targetId: nearby.playerTarget.id,
                  });
                }}
                className={`px-4 h-14 rounded-xl border font-display font-bold text-xs flex items-center gap-1.5 ${
                  nearby.playerTarget
                    ? 'bg-sky-600 border-sky-200 text-white shadow-lg'
                    : 'bg-black/45 border-white/15 text-white/35'
                }`}
              >
                <Hand className="w-4 h-4" />
                <span>{nearby.playerTarget ? `Tutukla: ${nearby.playerTarget.name}` : 'Tutukla'}</span>
              </button>
            )}

            {/* Jump Button */}
            <button
              onClick={() => engineRef.current?.triggerJump()}
              className="w-14 h-14 rounded-full bg-black/55 border border-amber-200/30 text-amber-100 font-display font-bold text-xs flex items-center justify-center active:scale-95"
            >
              Zıpla
            </button>
          </div>
        </div>

        {/* Portrait Phone Rotation Prompt */}
        <div className="landscape-lock-prompt hidden fixed inset-0 z-50 bg-[#110f0a] items-center justify-center p-6 text-center">
          <div className="max-w-xs space-y-3">
            <div className="mx-auto w-14 h-14 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center">
              <Smartphone className="w-7 h-7 text-amber-300 rotate-90" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#f7efd7]">Telefonu Yan Çevirin</h3>
            <p className="text-xs text-[#c7be9f]">
              En rahat 3D FPS görüşü ve çift parmak kontrolü için oyunu yan ekran tam modda oynayın.
            </p>
            <button
              onClick={() => enterLandscapeFullscreen()}
              className="px-4 h-10 rounded-lg bg-amber-500 text-black font-semibold text-xs inline-flex items-center gap-2"
            >
              <RotateCw className="w-4 h-4" />
              <span>Tam Ekran Yap</span>
            </button>
          </div>
        </div>

        {showKillerMenu && (
          <KillerActionMenu
            lightsOn={effectiveLightsOn}
            doorLockSeconds={room?.settings.doorLockSeconds ?? 10}
            sabotageCd={sabotageCd}
            lockCd={lockCd}
            distractionCd={distractionCd}
            boostCd={boostCd}
            onTrigger={handleKillerSabotage}
            onClose={() => setShowKillerMenu(false)}
          />
        )}

        {activeTask && (
          <TaskMiniGame
            label={activeTask.label}
            roomName={activeTask.roomName}
            kind={activeTask.kind}
            onComplete={handleTaskFinish}
            onClose={() => setActiveTask(null)}
          />
        )}

        {showSettings && (
          <SettingsModal prefs={prefs} onChange={setPrefs} onClose={() => setShowSettings(false)} />
        )}
      </div>
    );
  }

  // ===================== VIEW 2: END GAME SUMMARY =====================
  if (room?.phase === 'ended' && room.endSummary) {
    const isHumansWin = room.endSummary.winner === 'humans';
    return (
      <div className="relative w-full h-full flex items-center justify-center p-4 bg-[#110f0a]">
        <img
          src={LOBBY_HERO_IMG}
          alt="Sarı Koridor"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-25"
        />
        <div className="relative z-10 w-full max-w-2xl rounded-2xl bg-[#18140e]/95 border border-amber-200/25 p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
          <p className="text-xs font-medium text-amber-300/80 mb-1">Oyun Sona Erdi</p>
          <h1
            className={`font-display text-3xl font-bold mb-2 ${
              isHumansWin ? 'text-emerald-300' : 'text-red-300'
            }`}
          >
            {isHumansWin ? 'İnsanlar Kazandı' : 'Katiller Kazandı'}
          </h1>
          <p className="text-sm text-[#d6ccb2] mb-5">{room.endSummary.reason}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-6">
            {room.endSummary.roles.map((r) => {
              const ch = getCharacterById(r.characterId);
              const rm = ROLE_INFO[r.role];
              return (
                <div
                  key={r.id}
                  className="p-3 rounded-lg bg-[#231d15] border border-amber-200/15 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-8 h-8 rounded-full border border-white/25 shrink-0"
                      style={{ backgroundColor: ch.shirtColor }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{r.name}</div>
                      <div className="text-xs text-[#b8ae90] truncate">{ch.tag}</div>
                    </div>
                  </div>
                  <span className={`text-xs font-bold whitespace-nowrap ${rm.color.split(' ')[0]}`}>
                    {rm.title}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            {me?.isHost && (
              <button
                onClick={() => socketRef.current?.send({ type: 'game:return_lobby' })}
                className="flex-1 h-11 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Lobiye Dön</span>
              </button>
            )}
            <button
              onClick={() => socketRef.current?.send({ type: 'room:leave' })}
              className="px-5 h-11 rounded-lg bg-white/10 hover:bg-white/20 text-[#f3ecd8] font-medium text-sm"
            >
              Odadan Çık
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ===================== VIEW 3: INSIDE ROOM LOBBY =====================
  if (room && room.phase === 'lobby') {
    const isHost = room.hostId === clientId;
    return (
      <div className="relative w-full h-full overflow-y-auto bg-[#110f0a]">
        <img
          src={LOBBY_HERO_IMG}
          alt="Sarı Koridor Lobi"
          referrerPolicy="no-referrer"
          className="fixed inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="relative z-10 max-w-5xl mx-auto p-4 sm:p-6 min-h-full flex flex-col gap-5">
          {/* Room Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/15 pb-4">
            <div>
              <p className="text-xs text-[#b8ae90]">
                Oda Lobisi · {room.players.length}/{room.settings.maxPlayers} Oyuncu
              </p>
              <h1 className="font-display text-2xl font-bold text-[#f7efd7]">{room.name}</h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={copyRoomCode}
                className="h-10 px-3.5 rounded-lg bg-[#241e15] border border-amber-200/30 font-mono-nums text-sm text-amber-300 flex items-center gap-2"
              >
                <span>{room.code}</span>
                {copiedCode ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                onClick={handleToggleMic}
                className={`h-10 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
                  micActive && !micMuted
                    ? 'bg-emerald-600/90 border-emerald-300 text-white'
                    : 'bg-[#241e15] border-amber-200/25 text-amber-100'
                }`}
              >
                {micActive && !micMuted ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>Mikrofon</span>
              </button>
              <button
                onClick={() => setShowSettings(true)}
                aria-label="Ayarlar"
                className="w-10 h-10 rounded-lg bg-[#241e15] border border-amber-200/25 flex items-center justify-center"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                onClick={() => socketRef.current?.send({ type: 'room:leave' })}
                className="h-10 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium"
              >
                Ayrıl
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Player Roster */}
            <div className="lg:col-span-2 rounded-xl bg-[#18140e]/92 border border-amber-200/20 p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-base font-bold">Oyuncular (Rastgele 24 Karakter)</h2>
                <span className="text-xs text-[#b8ae90]">Her oyuncu farklı görünür</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {room.players.map((p) => {
                  const ch = getCharacterById(p.characterId);
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-lg bg-[#231d15] border border-amber-200/10 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-lg border border-white/20 shrink-0 flex items-center justify-center font-display font-bold text-sm text-white/95"
                          style={{ backgroundColor: ch.shirtColor }}
                        >
                          {p.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">
                            {p.name}
                            {p.isHost && <span className="ml-1.5 text-xs text-amber-300">Kurucu</span>}
                          </div>
                          <div className="text-xs text-[#b8ae90] truncate">
                            {ch.tag} · {p.speaking ? 'Konuşuyor' : p.micMuted ? 'Mik. Kapalı' : 'Hazır'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          p.ready ? 'text-emerald-300' : 'text-[#8c8470]'
                        }`}
                      >
                        {p.ready ? 'Hazır' : 'Bekliyor'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Room Settings & Start */}
            <div className="rounded-xl bg-[#18140e]/92 border border-amber-200/20 p-4 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={BREAKER_IMG}
                  alt="Şartel Kutusu"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-lg object-cover border border-amber-200/25 shrink-0"
                />
                <div>
                  <h2 className="font-display text-base font-bold">Oda Ayarları</h2>
                  <p className="text-xs text-[#b8ae90]">Rol dağılımı oyun başında gizlenir</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between mb-1.5 text-[#d6ccb2]">
                    <span>Katil Sayısı</span>
                    <span className="font-mono-nums text-amber-300">{room.settings.killerCount}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([1, 2] as const).map((k) => (
                      <button
                        key={k}
                        disabled={!isHost}
                        onClick={() =>
                          socketRef.current?.send({
                            type: 'room:settings',
                            settings: { killerCount: k },
                          })
                        }
                        className={`h-9 rounded-lg font-semibold ${
                          room.settings.killerCount === k
                            ? 'bg-amber-500 text-black'
                            : 'bg-[#282219] text-[#c7be9f]'
                        } disabled:opacity-60`}
                      >
                        {k} Katil
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-between items-center border-t border-amber-200/10 pt-2.5 text-[#d6ccb2]">
                  <span>Kapı Kilit Süresi</span>
                  <span className="font-mono-nums text-amber-300">{room.settings.doorLockSeconds} sn</span>
                </div>
                <div className="flex justify-between items-center text-[#d6ccb2]">
                  <span>Görev Sayısı</span>
                  <span className="font-mono-nums text-amber-300">{room.settings.taskTarget} adet</span>
                </div>
                <div className="flex justify-between items-center text-[#d6ccb2]">
                  <span>Ses & Ayak Sesi Menzili</span>
                  <span className="font-mono-nums text-amber-300">7 metre · Ekolu</span>
                </div>
              </div>

              <div className="mt-auto space-y-2 pt-2">
                {isHost ? (
                  <button
                    onClick={() => {
                      audioRef.current?.unlock();
                      enterLandscapeFullscreen();
                      socketRef.current?.send({ type: 'game:start' });
                    }}
                    className="w-full h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    <span>Oyunu Başlat</span>
                  </button>
                ) : (
                  <button
                    onClick={() =>
                      socketRef.current?.send({ type: 'room:ready', ready: !me?.ready })
                    }
                    className={`w-full h-12 rounded-xl font-display font-bold text-sm ${
                      me?.ready
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500 text-black'
                    }`}
                  >
                    {me?.ready ? 'Hazırsın (İptal Et)' : 'Hazır Ol'}
                  </button>
                )}
                <p className="text-[11px] text-[#b8ae90] text-center">
                  En az 2 gerçek oyuncuyla oyun başlar.
                </p>
              </div>
            </div>
          </div>
          {toast && (
            <div className="fixed left-1/2 bottom-6 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-black/90 border border-amber-200/30 text-xs text-amber-100">
              {toast}
            </div>
          )}
        </div>
        {showSettings && (
          <SettingsModal prefs={prefs} onChange={setPrefs} onClose={() => setShowSettings(false)} />
        )}
      </div>
    );
  }

  // ===================== VIEW 4: MAIN LANDING / ROOM BROWSER =====================
  return (
    <div className="relative w-full h-full overflow-y-auto bg-[#110f0a] text-[#f3ecd8]">
      <img
        src={LOBBY_HERO_IMG}
        alt="Sarı Koridor Backrooms"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#110f0a]/80 via-[#110f0a]/65 to-[#110f0a] pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 min-h-full flex flex-col justify-between gap-6">
        {/* Clean 3-zone header */}
        <header className="flex items-center justify-between gap-4 border-b border-amber-200/15 pb-3">
          <span className="font-display text-lg font-bold tracking-wide text-amber-200 whitespace-nowrap shrink-0">
            Sarı Koridor
          </span>
          <div className="hidden sm:flex items-center gap-4 text-xs text-[#c7be9f] whitespace-nowrap">
            <span>24 Karakter</span>
            <span aria-hidden="true">·</span>
            <span>7m Ekolu Ses</span>
            <span aria-hidden="true">·</span>
            <span>Telegram Uyumlu</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Ayarlar"
              className="w-9 h-9 rounded-lg bg-[#201a12] border border-amber-200/20 flex items-center justify-center hover:bg-[#2d2519]"
            >
              <Settings className="w-4 h-4 text-amber-200" />
            </button>
            <button
              onClick={() => enterLandscapeFullscreen()}
              className="h-9 px-3 rounded-lg bg-[#201a12] border border-amber-200/20 text-xs font-medium text-amber-100 whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <Maximize className="w-3.5 h-3.5" />
              <span>Tam Ekran</span>
            </button>
          </div>
        </header>

        {/* Main 2-column Hero + Lobby Panel */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center gap-4">
            <h1 className="font-display text-4xl sm:text-5xl font-bold leading-tight text-[#faf3dc] text-balance">
              Koridorlarda kimseye güvenme.
            </h1>
            <p className="text-sm sm:text-base text-[#d2c8aa] max-w-lg leading-relaxed">
              Çok odalı Backrooms evinde İşçi, Polis, Usta ve gizli Katil rollerini oyna.
              Ayak sesleri ve ekolu mikrofon sesi yalnızca 7 metreye kadar ulaşır.
            </p>

            {/* Identity input */}
            <div className="max-w-sm space-y-1.5 pt-1">
              <label className="block text-xs text-[#c7be9f]">
                {identity.fromTelegram
                  ? `Telegram kimliği alındı · ${identity.telegramId}`
                  : 'Oyuncu Adı'}
              </label>
              <input
                type="text"
                maxLength={20}
                value={identity.name}
                readOnly={identity.fromTelegram}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setIdentity((prev) => ({ ...prev, name: nextName }));
                  saveUserName(nextName);
                }}
                placeholder="İsminizi girin"
                className="w-full h-11 px-3.5 rounded-lg bg-[#1d1810] border border-amber-200/25 text-sm text-[#f7efd7] focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => {
                  audioRef.current?.unlock();
                  enterLandscapeFullscreen();
                  setPracticeLightsOn(true);
                  setPracticeDoors(DOORS.map((d) => ({ id: d.id, isOpen: false, lockedUntil: 0 })));
                  setPracticeTasks(
                    TASK_SPOTS.slice(0, 8).map((t) => ({
                      id: t.id,
                      roomId: t.roomId,
                      roomName: t.roomName,
                      label: t.label,
                      kind: t.kind,
                      completed: false,
                    })),
                  );
                  setPracticeMode(true);
                }}
                className="h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm tracking-wide flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>Haritayı Tek Gez (Deneme)</span>
              </button>
              <span className="text-xs text-[#b8ae90]">
                {connected ? 'Sunucu bağlı' : 'Bağlanıyor...'}
              </span>
            </div>
          </div>

          {/* Room Browser / Create Panel */}
          <div className="lg:col-span-6 rounded-2xl bg-[#18140e]/92 border border-amber-200/20 p-5 flex flex-col gap-4">
            <div className="flex items-center gap-1 p-1 bg-black/45 rounded-lg w-fit">
              <button
                onClick={() => setActiveTab('join')}
                className={`px-3.5 h-8 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'join' ? 'bg-amber-500 text-black' : 'text-[#c7be9f] hover:text-white'
                }`}
              >
                Odalara Katıl
              </button>
              <button
                onClick={() => setActiveTab('create')}
                className={`px-3.5 h-8 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'create' ? 'bg-amber-500 text-black' : 'text-[#c7be9f] hover:text-white'
                }`}
              >
                Yeni Oda Kur
              </button>
            </div>

            {activeTab === 'join' ? (
              <div className="space-y-4 flex-1 flex flex-col">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Oda kodu (ör. AB12CD)"
                    className="flex-1 h-10 px-3 rounded-lg bg-[#231d15] border border-amber-200/20 font-mono-nums text-sm uppercase focus:outline-none focus:border-amber-400"
                  />
                  <button
                    onClick={() => handleJoinRoom(joinCodeInput)}
                    disabled={joinCodeInput.trim().length < 4}
                    className="px-4 h-10 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-white/40 text-black font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Gir</span>
                  </button>
                </div>

                <div className="space-y-2 flex-1 min-h-[160px] max-h-[240px] overflow-y-auto pr-1">
                  {rooms.length === 0 ? (
                    <div className="h-full min-h-[140px] rounded-xl bg-black/30 border border-amber-200/10 flex flex-col items-center justify-center p-4 text-center">
                      <Users className="w-6 h-6 text-amber-200/40 mb-2" />
                      <p className="text-xs text-[#c7be9f]">Henüz açık oda yok.</p>
                      <button
                        onClick={() => setActiveTab('create')}
                        className="mt-2 text-xs font-semibold text-amber-300 underline underline-offset-4"
                      >
                        İlk odayı oluştur
                      </button>
                    </div>
                  ) : (
                    rooms.map((r) => (
                      <div
                        key={r.code}
                        className="p-3 rounded-lg bg-[#231d15] border border-amber-200/15 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{r.name}</div>
                          <div className="text-xs text-[#b8ae90] font-mono-nums">
                            {r.code} · {r.playerCount}/{r.maxPlayers} · {r.killerCount} Katil ·{' '}
                            {r.phase === 'playing' ? 'Oyunda' : 'Lobide'}
                          </div>
                        </div>
                        <button
                          disabled={r.phase === 'playing' || r.playerCount >= r.maxPlayers}
                          onClick={() => handleJoinRoom(r.code)}
                          className="px-3.5 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-white/40 text-black text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          Katıl
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-[#c7be9f] mb-1">Oda Adı</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={roomNameInput}
                    onChange={(e) => setRoomNameInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-[#231d15] border border-amber-200/20 text-sm focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#c7be9f] mb-1">Katil Sayısı</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([1, 2] as const).map((k) => (
                        <button
                          key={k}
                          onClick={() => setCreateKillers(k)}
                          className={`h-9 rounded-lg text-xs font-semibold ${
                            createKillers === k
                              ? 'bg-amber-500 text-black'
                              : 'bg-[#231d15] text-[#d6ccb2]'
                          }`}
                        >
                          {k} Katil
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-[#c7be9f] mb-1">
                      Maks. Oyuncu ({createMaxPlayers})
                    </label>
                    <input
                      type="range"
                      min={4}
                      max={12}
                      value={createMaxPlayers}
                      onChange={(e) => setCreateMaxPlayers(Number(e.target.value))}
                      className="w-full accent-amber-400 h-9"
                    />
                  </div>
                </div>

                <button
                  onClick={handleCreateRoom}
                  className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Oda Oluştur</span>
                </button>
              </div>
            )}
          </div>
        </main>

        {/* Quiet 4-role overview footer strip */}
        <footer className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-amber-200/15 pt-4 text-xs">
          <div className="flex items-start gap-2.5">
            <Wrench className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#f3ecd8]">İşçi</div>
              <div className="text-[#b8ae90]">Evdeki görevleri tamamla.</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#f3ecd8]">Polis</div>
              <div className="text-[#b8ae90]">Şüpheliyi yakala ve tutukla.</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Zap className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#f3ecd8]">Usta</div>
              <div className="text-[#b8ae90]">Kesilen şarteli tek sen açarsın.</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Skull className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#f3ecd8]">Katil</div>
              <div className="text-[#b8ae90]">Sabotaj yap. Polisi öldürme!</div>
            </div>
          </div>
        </footer>
      </div>

      {toast && (
        <div className="fixed left-1/2 bottom-6 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-black/90 border border-amber-200/30 text-xs text-amber-100">
          {toast}
        </div>
      )}

      {showSettings && (
        <SettingsModal prefs={prefs} onChange={setPrefs} onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
}
