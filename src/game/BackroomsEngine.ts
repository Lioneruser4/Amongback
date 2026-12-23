import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BREAKER_POS,
  DOOR_HEIGHT,
  DOOR_LINTELS,
  DOORS,
  EYE_HEIGHT,
  getDoorCollider,
  getLocationNameAt,
  getRoomAt,
  getStaticColliders,
  MAP_HALF_D,
  MAP_HALF_W,
  PAINTINGS,
  PLAYER_RADIUS,
  PROPS,
  resolveCircleAABB,
  resolveCircleCircle,
  ROOM_ZONES,
  TASK_SPOTS,
  WALL_HEIGHT,
  WALLS,
} from '../shared/mapData.ts';
import type { AABB2D, DoorDef, PropDef } from '../shared/mapData.ts';
import type {
  ClientPreferences,
  DoorState,
  PlayerPublicState,
  Role,
  TaskState,
} from '../shared/types.ts';
import { SpatialAudioEngine } from './audioEngine.ts';
import {
  buildArticulatedCharacter,
  updateCharacterAnimation,
} from './characterMesh.ts';
import type { ArticulatedCharacter } from './characterMesh.ts';
import {
  createPaintingTexture,
  createProceduralTextures,
  createRoomSignTexture,
} from './textures.ts';
import type { TexturePack } from './textures.ts';

export interface NearbyContext {
  locationName: string;
  door: { id: string; label: string; isOpen: boolean; lockedSecs: number } | null;
  task: { id: string; label: string; roomName: string; kind: TaskState['kind'] } | null;
  breaker: { near: boolean; lightsOn: boolean; canFix: boolean } | null;
  playerTarget: { id: string; name: string; dist: number } | null;
  fps: number;
}

interface DoorVisual {
  def: DoorDef;
  pivot: THREE.Group;
  lockBar: THREE.Mesh;
  currentAngle: number;
  isOpen: boolean;
  lockedUntil: number;
  collider: AABB2D;
}

interface RemoteActor {
  state: PlayerPublicState;
  mesh: ArticulatedCharacter;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  stepAccum: number;
}

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BackroomsEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TexturePack;
  private isSoftwareGl: boolean;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private roomLights: THREE.PointLight[] = [];
  private lightPanels: THREE.MeshStandardMaterial[] = [];
  private emergencyLights: THREE.PointLight[] = [];
  private flashlight: THREE.SpotLight;
  private breakerLever!: THREE.Mesh;
  private breakerBeacon!: THREE.Mesh;
  private taskMarkers = new Map<string, THREE.Group>();

  private staticColliders: AABB2D[];
  private doors = new Map<string, DoorVisual>();
  private remotes = new Map<string, RemoteActor>();

  private localPos = { x: 0, y: 0, z: 0 };
  private localVelY = 0;
  private localYaw = 0;
  private localPitch = 0;
  private localGrounded = true;
  private localMoving = false;
  private localSprinting = false;
  private localFlashlightOn = false;
  private localAlive = true;
  private localArrested = false;
  private localRole: Role = 'worker';
  private localId = '';
  private lightsOn = true;
  private speedBoostUntil = 0;

  private moveSpeed = 4.6;
  private sprintSpeed = 6.9;

  private joyInput = { x: 0, y: 0 };
  private sprintHeld = false;
  private keys = new Set<string>();
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private headBobPhase = 0;
  private stepAccum = 0;
  private lastMoveSendAt = 0;
  private lastHudEmitAt = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private currentFps = 60;

  private frameId = 0;
  private lastTime = 0;
  private disposed = false;

  private prefs: ClientPreferences;
  private audio: SpatialAudioEngine;
  private onMoveEmit: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    moving: boolean;
    sprinting: boolean;
    grounded: boolean;
    flashlightOn: boolean;
  }) => void;
  private onNearbyChange: (ctx: NearbyContext) => void;
  private tasks: TaskState[] = [];
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(opts: {
    container: HTMLElement;
    prefs: ClientPreferences;
    audio: SpatialAudioEngine;
    onMoveEmit: BackroomsEngine['onMoveEmit'];
    onNearbyChange: (ctx: NearbyContext) => void;
  }) {
    this.container = opts.container;
    this.prefs = opts.prefs;
    this.audio = opts.audio;
    this.onMoveEmit = opts.onMoveEmit;
    this.onNearbyChange = opts.onNearbyChange;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f1b11);
    this.scene.fog = new THREE.FogExp2(0x1f1b11, 0.042);

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 68);
    this.camera.rotation.order = 'YXZ';

    const enableShadows = !this.isSoftwareGl && this.prefs.graphicsQuality === 'high';
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.prefs.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.applyPixelRatio();

    this.container.appendChild(this.renderer.domElement);

    // Studio environment reflection (works smoothly on every device)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
    );

    // Balanced warm/cool Backrooms lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xf3e4aa, 0x3b321e, 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff0c2, 0.65);
    this.keyLight.position.set(12, 22, 10);
    if (enableShadows) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.left = -28;
      this.keyLight.shadow.camera.right = 28;
      this.keyLight.shadow.camera.top = 24;
      this.keyLight.shadow.camera.bottom = -24;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    // Player flashlight (SpotLight attached to camera)
    this.flashlight = new THREE.SpotLight(0xfff4d0, 0, 18, Math.PI / 5.2, 0.45, 1.3);
    this.flashlight.position.set(0.18, -0.15, 0);
    this.flashlight.target.position.set(0, -0.1, -6);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);
    this.scene.add(this.camera);

    this.staticColliders = getStaticColliders();

    this.buildArchitecture();
    this.buildDoors();
    this.buildProps();
    this.buildBreakerBox();
    this.buildPaintingsAndSigns();

    this.bindEvents();
    this.lastTime = performance.now();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.loop();
  }

  private applyPixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxCap =
      this.prefs.graphicsQuality === 'low'
        ? 1.0
        : this.prefs.graphicsQuality === 'medium'
          ? 1.4
          : 2.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxCap));
  }

  private buildArchitecture() {
    // Base carpet floor across whole building
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.floorCarpet,
      roughness: 0.94,
      metalness: 0.02,
    });
    const baseFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_HALF_W * 2, MAP_HALF_D * 2),
      floorMat,
    );
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.receiveShadow = true;
    this.scene.add(baseFloor);
    this.disposables.push(floorMat, baseFloor.geometry);

    // Per-room floor overlays (offset +0.015 on Y to prevent Z-fighting!)
    const roomFloorMats = {
      tile: new THREE.MeshStandardMaterial({
        map: this.textures.floorTile,
        roughness: 0.45,
        metalness: 0.08,
      }),
      concrete: new THREE.MeshStandardMaterial({
        map: this.textures.floorConcrete,
        roughness: 0.88,
        metalness: 0.06,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: this.textures.floorWood,
        roughness: 0.58,
        metalness: 0.05,
      }),
    };
    this.disposables.push(roomFloorMats.tile, roomFloorMats.concrete, roomFloorMats.wood);

    for (const r of ROOM_ZONES) {
      if (r.floor === 'carpet') continue;
      const rw = r.maxX - r.minX;
      const rd = r.maxZ - r.minZ;
      const geo = new THREE.PlaneGeometry(rw, rd);
      const m = new THREE.Mesh(geo, roomFloorMats[r.floor]);
      m.rotation.x = -Math.PI / 2;
      m.position.set((r.minX + r.maxX) / 2, 0.018, (r.minZ + r.maxZ) / 2);
      m.receiveShadow = true;
      this.scene.add(m);
      this.disposables.push(geo);
    }

    // Drop ceiling
    const ceilMat = new THREE.MeshStandardMaterial({
      map: this.textures.ceilingGrid,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_HALF_W * 2, MAP_HALF_D * 2),
      ceilMat,
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = WALL_HEIGHT;
    this.scene.add(ceil);
    this.disposables.push(ceilMat, ceil.geometry);

    // Wall material presets
    const wallMats = {
      yellow: new THREE.MeshStandardMaterial({
        map: this.textures.wallpaperYellow,
        roughness: 0.88,
        metalness: 0.02,
      }),
      concrete: new THREE.MeshStandardMaterial({
        map: this.textures.wallConcrete,
        roughness: 0.84,
        metalness: 0.08,
      }),
      tile: new THREE.MeshStandardMaterial({
        map: this.textures.wallTile,
        roughness: 0.42,
        metalness: 0.08,
      }),
      dark_wood: new THREE.MeshStandardMaterial({
        map: this.textures.wallDarkWood,
        roughness: 0.65,
        metalness: 0.06,
      }),
    };
    this.disposables.push(...Object.values(wallMats));

    // Build all walls
    for (const w of WALLS) {
      const h = w.h ?? WALL_HEIGHT;
      const geo = new THREE.BoxGeometry(w.w, h, w.d);
      const mat = wallMats[w.style ?? 'yellow'];
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(w.x, h / 2, w.z);
      mesh.receiveShadow = true;
      mesh.castShadow = !this.isSoftwareGl && this.prefs.graphicsQuality === 'high';
      this.scene.add(mesh);
      this.disposables.push(geo);
    }

    // Door lintels above doorways
    for (const l of DOOR_LINTELS) {
      const h = l.h ?? WALL_HEIGHT - DOOR_HEIGHT;
      const geo = new THREE.BoxGeometry(l.w, h, l.d);
      const mesh = new THREE.Mesh(geo, wallMats.yellow);
      mesh.position.set(l.x, DOOR_HEIGHT + h / 2, l.z);
      this.scene.add(mesh);
      this.disposables.push(geo);
    }

    // Fluorescent ceiling light panels (instanced frame + glowing diffuser)
    const lightPositions: Array<{ x: number; z: number; room: boolean }> = [
      { x: 0, z: 0, room: true },
      { x: -4.5, z: -2.5, room: true },
      { x: 4.5, z: 2.5, room: true },
      { x: -18, z: -14, room: true },
      { x: -18, z: -1, room: true },
      { x: -18, z: 13, room: true },
      { x: 18, z: -13, room: true },
      { x: 18, z: 1, room: true },
      { x: 18, z: 14, room: true },
      { x: 0, z: -15, room: true },
      { x: 0, z: 15, room: true },
      // Corridors
      { x: -10, z: -13, room: false },
      { x: -10, z: -1, room: false },
      { x: -10, z: 13, room: false },
      { x: 10, z: -13, room: false },
      { x: 10, z: -1, room: false },
      { x: 10, z: 13, room: false },
      { x: 0, z: -8, room: false },
      { x: 0, z: 8, room: false },
    ];

    const panelGeo = new THREE.BoxGeometry(1.5, 0.08, 0.52);
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0xfef4d2,
      emissive: 0xf7e09b,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    this.lightPanels.push(panelMat);
    this.disposables.push(panelGeo, panelMat);

    const panelInst = new THREE.InstancedMesh(panelGeo, panelMat, lightPositions.length);
    const dummy = new THREE.Object3D();
    lightPositions.forEach((p, idx) => {
      dummy.position.set(p.x, WALL_HEIGHT - 0.05, p.z);
      dummy.rotation.set(0, p.room ? 0 : Math.PI / 2, 0);
      dummy.updateMatrix();
      panelInst.setMatrixAt(idx, dummy.matrix);
    });
    panelInst.computeBoundingSphere();
    this.scene.add(panelInst);

    // Keep real PointLight count modest for mobile FPS (7 key lights cover entire mansion!)
    const pointCoords = [
      { x: 0, z: 0, i: 14, d: 18 },
      { x: -18, z: -14, i: 10, d: 15 },
      { x: -18, z: 1, i: 10, d: 16 },
      { x: 18, z: -13, i: 11, d: 15 },
      { x: 18, z: 1, i: 11, d: 15 },
      { x: 0, z: -15, i: 12, d: 15 },
      { x: 0, z: 15, i: 12, d: 15 },
    ];
    for (const c of pointCoords) {
      const pl = new THREE.PointLight(0xffeab0, c.i, c.d, 1.5);
      pl.position.set(c.x, WALL_HEIGHT - 0.35, c.z);
      this.scene.add(pl);
      this.roomLights.push(pl);
    }

    // Subtle red emergency lights active ONLY during blackout
    const emergencyCoords = [
      { x: BREAKER_POS.x + 1.5, z: BREAKER_POS.z + 1.2 },
      { x: 0, z: 0 },
      { x: -10, z: -1 },
      { x: 10, z: 1 },
    ];
    for (const c of emergencyCoords) {
      const el = new THREE.PointLight(0xdc2626, 0, 12, 1.6);
      el.position.set(c.x, 2.7, c.z);
      this.scene.add(el);
      this.emergencyLights.push(el);
    }
  }

  private buildDoors() {
    const doorMat = new THREE.MeshStandardMaterial({
      map: this.textures.doorWood,
      roughness: 0.62,
      metalness: 0.08,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x382414,
      roughness: 0.72,
      metalness: 0.1,
    });
    const knobMat = new THREE.MeshStandardMaterial({
      color: 0xc9a246,
      roughness: 0.28,
      metalness: 0.86,
    });
    const lockMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    this.disposables.push(doorMat, frameMat, knobMat, lockMat);

    for (const d of DOORS) {
      const pivot = new THREE.Group();
      const hingeOffset = (d.width / 2) * d.hingeSide;

      if (d.axis === 'x') {
        pivot.position.set(d.x + hingeOffset, 0, d.z);
      } else {
        pivot.position.set(d.x, 0, d.z + hingeOffset);
      }

      const leafGeo = new THREE.BoxGeometry(
        d.axis === 'x' ? d.width - 0.08 : 0.09,
        DOOR_HEIGHT - 0.04,
        d.axis === 'z' ? d.width - 0.08 : 0.09,
      );
      const leaf = new THREE.Mesh(leafGeo, doorMat);
      leaf.castShadow = !this.isSoftwareGl && this.prefs.graphicsQuality === 'high';
      leaf.receiveShadow = true;

      if (d.axis === 'x') {
        leaf.position.set(-hingeOffset, DOOR_HEIGHT / 2, 0);
      } else {
        leaf.position.set(0, DOOR_HEIGHT / 2, -hingeOffset);
      }
      pivot.add(leaf);

      // Brass door handles both sides
      const knobGeo = new THREE.SphereGeometry(0.055, 10, 8);
      const knob1 = new THREE.Mesh(knobGeo, knobMat);
      const knob2 = new THREE.Mesh(knobGeo, knobMat);
      if (d.axis === 'x') {
        knob1.position.set(-hingeOffset * 1.68, 1.04, 0.08);
        knob2.position.set(-hingeOffset * 1.68, 1.04, -0.08);
      } else {
        knob1.position.set(0.08, 1.04, -hingeOffset * 1.68);
        knob2.position.set(-0.08, 1.04, -hingeOffset * 1.68);
      }
      pivot.add(knob1, knob2);

      // Red glowing lock bar (only visible during 10s killer lock!)
      const barGeo = new THREE.BoxGeometry(
        d.axis === 'x' ? d.width * 0.65 : 0.14,
        0.1,
        d.axis === 'z' ? d.width * 0.65 : 0.14,
      );
      const lockBar = new THREE.Mesh(barGeo, lockMat);
      if (d.axis === 'x') lockBar.position.set(-hingeOffset, 1.25, 0);
      else lockBar.position.set(0, 1.25, -hingeOffset);
      lockBar.visible = false;
      pivot.add(lockBar);

      this.scene.add(pivot);
      this.disposables.push(leafGeo, knobGeo, barGeo);

      // Door trim frame posts
      const postGeo = new THREE.BoxGeometry(0.14, DOOR_HEIGHT, 0.42);
      const p1 = new THREE.Mesh(postGeo, frameMat);
      const p2 = new THREE.Mesh(postGeo, frameMat);
      if (d.axis === 'x') {
        p1.position.set(d.x - d.width / 2, DOOR_HEIGHT / 2, d.z);
        p2.position.set(d.x + d.width / 2, DOOR_HEIGHT / 2, d.z);
      } else {
        p1.position.set(d.x, DOOR_HEIGHT / 2, d.z - d.width / 2);
        p2.position.set(d.x, DOOR_HEIGHT / 2, d.z + d.width / 2);
        p1.rotation.y = Math.PI / 2;
        p2.rotation.y = Math.PI / 2;
      }
      this.scene.add(p1, p2);
      this.disposables.push(postGeo);

      this.doors.set(d.id, {
        def: d,
        pivot,
        lockBar,
        currentAngle: 0,
        isOpen: false,
        lockedUntil: 0,
        collider: getDoorCollider(d),
      });
    }
  }

  private buildProps() {
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x4b3321, roughness: 0.66, metalness: 0.06 });
    const woodMid = new THREE.MeshStandardMaterial({ color: 0x6f4d30, roughness: 0.62, metalness: 0.04 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x4e545c, roughness: 0.36, metalness: 0.76 });
    const metalDark = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.42, metalness: 0.72 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x99794c, roughness: 0.88, metalness: 0.02 });
    const fabricMat = new THREE.MeshStandardMaterial({ color: 0x6b4d38, roughness: 0.9, metalness: 0.02 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xd6d1c4, roughness: 0.25, metalness: 0.08 });
    const plantMat = new THREE.MeshStandardMaterial({ color: 0x3e663e, roughness: 0.82, metalness: 0.02 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x38bdf8, emissiveIntensity: 0.5, roughness: 0.2 });
    this.disposables.push(woodDark, woodMid, metalMat, metalDark, crateMat, fabricMat, ceramicMat, plantMat, screenMat);

    const addBox = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = true;
      g.add(m);
      this.disposables.push(geo);
      return m;
    };

    for (const p of PROPS as PropDef[]) {
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.rotY;

      switch (p.kind) {
        case 'desk':
        case 'dining_table':
        case 'conference_table':
        case 'coffee_table': {
          const topY = p.h;
          addBox(g, p.w, 0.08, p.d, 0, topY - 0.04, 0, woodMid);
          const lx = p.w / 2 - 0.1;
          const lz = p.d / 2 - 0.1;
          addBox(g, 0.09, topY - 0.08, 0.09, -lx, (topY - 0.08) / 2, -lz, metalDark);
          addBox(g, 0.09, topY - 0.08, 0.09, lx, (topY - 0.08) / 2, -lz, metalDark);
          addBox(g, 0.09, topY - 0.08, 0.09, -lx, (topY - 0.08) / 2, lz, metalDark);
          addBox(g, 0.09, topY - 0.08, 0.09, lx, (topY - 0.08) / 2, lz, metalDark);
          if (p.kind === 'desk') {
            // Monitor on desk
            addBox(g, 0.56, 0.34, 0.04, 0, topY + 0.25, -0.15, screenMat);
            addBox(g, 0.08, 0.1, 0.08, 0, topY + 0.05, -0.15, metalDark);
          }
          break;
        }
        case 'chair': {
          addBox(g, 0.5, 0.07, 0.5, 0, 0.46, 0, fabricMat);
          addBox(g, 0.5, 0.48, 0.07, 0, 0.72, -0.22, fabricMat);
          addBox(g, 0.08, 0.44, 0.08, 0, 0.22, 0, metalDark);
          addBox(g, 0.44, 0.05, 0.44, 0, 0.04, 0, metalDark);
          break;
        }
        case 'sofa': {
          addBox(g, 2.2, 0.36, 0.9, 0, 0.22, 0, fabricMat);
          addBox(g, 2.2, 0.48, 0.2, 0, 0.6, -0.35, fabricMat);
          addBox(g, 0.2, 0.52, 0.9, -1.0, 0.38, 0, fabricMat);
          addBox(g, 0.2, 0.52, 0.9, 1.0, 0.38, 0, fabricMat);
          break;
        }
        case 'shelf':
        case 'bookshelf': {
          const mat = p.kind === 'bookshelf' ? woodDark : metalMat;
          addBox(g, 2.3, p.h, 0.06, 0, p.h / 2, -0.3, mat);
          for (let y = 0.2; y <= p.h - 0.1; y += 0.52) {
            addBox(g, 2.3, 0.05, 0.65, 0, y, 0, mat);
          }
          addBox(g, 0.07, p.h, 0.65, -1.12, p.h / 2, 0, mat);
          addBox(g, 0.07, p.h, 0.65, 1.12, p.h / 2, 0, mat);
          // Boxes/books on shelves
          addBox(g, 0.48, 0.32, 0.45, -0.5, 0.4, 0.05, crateMat);
          addBox(g, 0.44, 0.3, 0.42, 0.5, 0.92, 0.05, crateMat);
          addBox(g, 0.5, 0.28, 0.4, 0.0, 1.42, 0.05, ceramicMat);
          break;
        }
        case 'crate': {
          addBox(g, p.w * 0.9, p.h, p.d * 0.9, 0, p.h / 2, 0, crateMat);
          addBox(g, p.w * 0.94, 0.08, p.d * 0.94, 0, p.h - 0.08, 0, woodDark);
          break;
        }
        case 'plant': {
          const potGeo = new THREE.CylinderGeometry(0.26, 0.2, 0.42, 10);
          const pot = new THREE.Mesh(potGeo, ceramicMat);
          pot.position.y = 0.21;
          g.add(pot);
          const stemGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.65, 8);
          const stem = new THREE.Mesh(stemGeo, woodDark);
          stem.position.y = 0.65;
          g.add(stem);
          const leafGeo = new THREE.DodecahedronGeometry(0.42, 0);
          const leaves = new THREE.Mesh(leafGeo, plantMat);
          leaves.position.y = 1.15;
          leaves.scale.set(1, 1.1, 1);
          g.add(leaves);
          this.disposables.push(potGeo, stemGeo, leafGeo);
          break;
        }
        case 'cabinet':
        case 'locker': {
          addBox(g, p.w * 0.95, p.h, p.d * 0.95, 0, p.h / 2, 0, metalMat);
          addBox(g, p.w * 0.98, 0.06, p.d * 0.98, 0, p.h - 0.03, 0, metalDark);
          break;
        }
        case 'fridge':
        case 'vending': {
          addBox(g, p.w * 0.92, p.h, p.d * 0.92, 0, p.h / 2, 0, p.kind === 'fridge' ? ceramicMat : metalDark);
          if (p.kind === 'vending') {
            addBox(g, 0.72, 1.15, 0.04, 0, 1.25, p.d * 0.46, screenMat);
          }
          break;
        }
        case 'server_rack': {
          addBox(g, 0.95, p.h, 0.85, 0, p.h / 2, 0, metalDark);
          addBox(g, 0.82, 0.14, 0.04, 0, 1.5, 0.44, screenMat);
          addBox(g, 0.82, 0.14, 0.04, 0, 1.15, 0.44, screenMat);
          break;
        }
        case 'boiler': {
          const tankGeo = new THREE.CylinderGeometry(p.w * 0.4, p.w * 0.4, p.h, 16);
          const tank = new THREE.Mesh(tankGeo, metalMat);
          tank.position.y = p.h / 2;
          g.add(tank);
          const pipeGeo = new THREE.CylinderGeometry(0.1, 0.1, WALL_HEIGHT - p.h + 0.3, 10);
          const pipe = new THREE.Mesh(pipeGeo, metalDark);
          pipe.position.set(0, p.h + (WALL_HEIGHT - p.h) / 2, 0);
          g.add(pipe);
          this.disposables.push(tankGeo, pipeGeo);
          break;
        }
        case 'counter':
        case 'sink': {
          addBox(g, p.w * 0.96, p.h - 0.06, p.d * 0.94, 0, (p.h - 0.06) / 2, 0, woodDark);
          addBox(g, p.w, 0.08, p.d, 0, p.h - 0.04, 0, ceramicMat);
          break;
        }
        case 'trash_bin': {
          const binGeo = new THREE.CylinderGeometry(0.24, 0.2, p.h, 12);
          const bin = new THREE.Mesh(binGeo, metalDark);
          bin.position.y = p.h / 2;
          g.add(bin);
          this.disposables.push(binGeo);
          break;
        }
      }

      this.scene.add(g);
    }
  }

  private buildBreakerBox() {
    const g = new THREE.Group();
    g.position.set(BREAKER_POS.x, BREAKER_POS.y, BREAKER_POS.z);

    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.42,
      metalness: 0.78,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.5,
      metalness: 0.2,
    });
    const leverMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.4,
      roughness: 0.35,
      metalness: 0.5,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.disposables.push(boxMat, stripeMat, leverMat, beaconMat);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.36), boxMat);
    g.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.26, 0.38), stripeMat);
    stripe.position.x = 0.36;
    g.add(stripe);

    this.breakerLever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.26), leverMat);
    this.breakerLever.position.set(-0.08, 0.02, 0.24);
    g.add(this.breakerLever);

    this.breakerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), beaconMat);
    this.breakerBeacon.position.set(0, 0.72, 0.14);
    g.add(this.breakerBeacon);

    const signTex = createRoomSignTexture('ŞARTEL');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.28), signMat);
    sign.position.set(0, 1.02, 0.2);
    g.add(sign);
    this.disposables.push(signTex, signMat);

    this.scene.add(g);
  }

  private buildPaintingsAndSigns() {
    for (const p of PAINTINGS) {
      const tex = createPaintingTexture(p.seed);
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2615, roughness: 0.55, metalness: 0.15 });
      const artMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 });
      const g = new THREE.Group();
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = p.rotY;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.08, 0.08), frameMat);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.94), artMat);
      art.position.z = 0.045;
      g.add(frame, art);
      this.scene.add(g);
      this.disposables.push(tex, frameMat, artMat);
    }

    // Room signs above doorways
    for (const d of DOORS) {
      const tex = createRoomSignTexture(d.label.split(' ')[0]);
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const geo = new THREE.PlaneGeometry(1.05, 0.26);
      const s1 = new THREE.Mesh(geo, mat);
      const s2 = new THREE.Mesh(geo, mat);
      if (d.axis === 'x') {
        s1.position.set(d.x, DOOR_HEIGHT + 0.34, d.z + 0.21);
        s2.position.set(d.x, DOOR_HEIGHT + 0.34, d.z - 0.21);
        s2.rotation.y = Math.PI;
      } else {
        s1.position.set(d.x + 0.21, DOOR_HEIGHT + 0.34, d.z);
        s1.rotation.y = Math.PI / 2;
        s2.position.set(d.x - 0.21, DOOR_HEIGHT + 0.34, d.z);
        s2.rotation.y = -Math.PI / 2;
      }
      this.scene.add(s1, s2);
      this.disposables.push(tex, mat, geo);
    }
  }

  public syncTasks(tasks: TaskState[]) {
    this.tasks = tasks;
    const activeIds = new Set(tasks.filter((t) => !t.completed).map((t) => t.id));

    for (const [id, marker] of this.taskMarkers.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(marker);
        this.taskMarkers.delete(id);
      }
    }

    for (const task of tasks) {
      if (task.completed || this.taskMarkers.has(task.id)) continue;
      const spot = TASK_SPOTS.find((s) => s.id === task.id);
      if (!spot) continue;
      const g = new THREE.Group();
      g.position.set(spot.x, 0.04, spot.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 20), ringMat);
      ring.rotation.x = -Math.PI / 2;
      g.add(ring);

      const gemMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), gemMat);
      gem.position.y = 1.25;
      gem.name = 'gem';
      g.add(gem);

      this.scene.add(g);
      this.taskMarkers.set(task.id, g);
      this.disposables.push(ringMat, gemMat);
    }
  }

  public setLocalRoleAndStatus(opts: {
    id: string;
    role: Role;
    alive: boolean;
    arrested: boolean;
    moveSpeed?: number;
    sprintSpeed?: number;
    speedBoostUntil?: number;
  }) {
    this.localId = opts.id;
    this.localRole = opts.role;
    this.localAlive = opts.alive;
    this.localArrested = opts.arrested;
    if (opts.moveSpeed) this.moveSpeed = opts.moveSpeed;
    if (opts.sprintSpeed) this.sprintSpeed = opts.sprintSpeed;
    if (opts.speedBoostUntil !== undefined) this.speedBoostUntil = opts.speedBoostUntil;
  }

  public teleportLocal(x: number, z: number, yaw = 0) {
    this.localPos.x = x;
    this.localPos.y = 0;
    this.localPos.z = z;
    this.localYaw = yaw;
    this.localPitch = 0;
    this.localVelY = 0;
  }

  public setLightsOn(lightsOn: boolean) {
    if (this.lightsOn === lightsOn) return;
    this.lightsOn = lightsOn;
    this.audio.setLightsOn(lightsOn);
    this.audio.playBreakerClunk(lightsOn);

    if (lightsOn) {
      this.scene.background = new THREE.Color(0x1f1b11);
      (this.scene.fog as THREE.FogExp2).color.set(0x1f1b11);
      (this.scene.fog as THREE.FogExp2).density = 0.042;
      this.hemiLight.intensity = 0.78;
      this.keyLight.intensity = 0.65;
      this.roomLights.forEach((l) => (l.intensity = 11));
      this.lightPanels.forEach((m) => (m.emissiveIntensity = 1.5));
      this.emergencyLights.forEach((l) => (l.intensity = 0));
      (this.breakerBeacon.material as THREE.MeshStandardMaterial).color.setHex(0x22c55e);
      (this.breakerBeacon.material as THREE.MeshStandardMaterial).emissive.setHex(0x22c55e);
    } else {
      this.scene.background = new THREE.Color(0x070605);
      (this.scene.fog as THREE.FogExp2).color.set(0x070605);
      (this.scene.fog as THREE.FogExp2).density = 0.088;
      this.hemiLight.intensity = 0.09;
      this.keyLight.intensity = 0.05;
      this.roomLights.forEach((l) => (l.intensity = 0));
      this.lightPanels.forEach((m) => (m.emissiveIntensity = 0.05));
      this.emergencyLights.forEach((l) => (l.intensity = 6.5));
      (this.breakerBeacon.material as THREE.MeshStandardMaterial).color.setHex(0xef4444);
      (this.breakerBeacon.material as THREE.MeshStandardMaterial).emissive.setHex(0xef4444);
      // Auto-turn on flashlight so player isn't completely blind
      this.localFlashlightOn = true;
      this.flashlight.intensity = 14;
    }
  }

  public toggleFlashlight(): boolean {
    this.localFlashlightOn = !this.localFlashlightOn;
    this.flashlight.intensity = this.localFlashlightOn ? (this.lightsOn ? 9 : 16) : 0;
    return this.localFlashlightOn;
  }

  public syncDoors(doorStates: DoorState[]) {
    for (const ds of doorStates) {
      this.updateSingleDoor(ds);
    }
  }

  public updateSingleDoor(ds: DoorState) {
    const dv = this.doors.get(ds.id);
    if (!dv) return;
    if (dv.isOpen !== ds.isOpen) {
      dv.isOpen = ds.isOpen;
    }
    dv.lockedUntil = ds.lockedUntil;
  }

  public syncRemotePlayers(players: PlayerPublicState[]) {
    const keepIds = new Set<string>();
    const enableShadows = !this.isSoftwareGl && this.prefs.graphicsQuality === 'high';

    for (const p of players) {
      if (p.id === this.localId) continue;
      keepIds.add(p.id);

      let actor = this.remotes.get(p.id);
      if (!actor || actor.state.characterId !== p.characterId) {
        if (actor) {
          this.scene.remove(actor.mesh.root);
          actor.mesh.dispose();
        }
        const mesh = buildArticulatedCharacter(p.characterId, p.name, enableShadows);
        mesh.root.position.set(p.x, p.y, p.z);
        this.scene.add(mesh.root);
        actor = {
          state: { ...p },
          mesh,
          targetX: p.x,
          targetY: p.y,
          targetZ: p.z,
          targetYaw: p.yaw,
          stepAccum: 0,
        };
        this.remotes.set(p.id, actor);
      } else {
        actor.state = { ...p };
        actor.targetX = p.x;
        actor.targetY = p.y;
        actor.targetZ = p.z;
        actor.targetYaw = p.yaw;
      }
    }

    for (const [id, actor] of this.remotes.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(actor.mesh.root);
        actor.mesh.dispose();
        this.remotes.delete(id);
      }
    }
  }

  public updateRemoteTransform(p: Pick<PlayerPublicState, 'id' | 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'moving' | 'sprinting' | 'grounded' | 'flashlightOn' | 'speedBoostUntil'>) {
    const actor = this.remotes.get(p.id);
    if (!actor) return;
    actor.targetX = p.x;
    actor.targetY = p.y;
    actor.targetZ = p.z;
    actor.targetYaw = p.yaw;
    actor.state.pitch = p.pitch;
    actor.state.moving = p.moving;
    actor.state.sprinting = p.sprinting;
    actor.state.grounded = p.grounded;
    actor.state.flashlightOn = p.flashlightOn;
    actor.state.speedBoostUntil = p.speedBoostUntil;
  }

  public updateRemoteMic(id: string, muted: boolean, speaking: boolean) {
    const actor = this.remotes.get(id);
    if (!actor) return;
    actor.state.micMuted = muted;
    actor.state.speaking = speaking;
  }

  public setJoystick(x: number, y: number) {
    this.joyInput.x = x;
    this.joyInput.y = y;
  }

  public setSprintHeld(held: boolean) {
    this.sprintHeld = held;
  }

  public triggerJump() {
    if (!this.localGrounded || !this.localAlive || this.localArrested) return;
    this.localVelY = 4.9;
    this.localGrounded = false;
  }

  public applyLookDelta(dx: number, dy: number) {
    const sens = 0.0042 * this.prefs.lookSensitivity;
    this.localYaw -= dx * sens;
    const inv = this.prefs.invertY ? -1 : 1;
    this.localPitch = THREE.MathUtils.clamp(
      this.localPitch - dy * sens * inv,
      -1.28,
      1.28,
    );
  }

  public updatePreferences(prefs: ClientPreferences) {
    this.prefs = prefs;
    this.applyPixelRatio();
    this.audio.setVolumes(prefs.masterVolume, prefs.sfxVolume, prefs.voiceVolume);
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyPixelRatio();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
    this.keys.add(e.code);
    if (e.code === 'Space') this.triggerJump();
    if (e.code === 'KeyF') this.toggleFlashlight();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    this.audio.unlock();
    if (e.button === 0) {
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onMouseUp = () => {
    this.draggingLook = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement === this.renderer.domElement) {
      this.applyLookDelta(e.movementX, e.movementY);
      return;
    }
    if (!this.draggingLook) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.applyLookDelta(dx * 1.1, dy * 1.1);
  };

  private stepPhysics(dt: number) {
    // Combine keyboard & joystick
    let moveX = this.joyInput.x;
    let moveZ = this.joyInput.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const canMove = !this.localArrested;
    const sprinting =
      canMove && len > 0.25 && (this.sprintHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    const boost = Date.now() < this.speedBoostUntil ? 1.4 : 1.0;
    const speed = (sprinting ? this.sprintSpeed : this.moveSpeed) * boost;

    if (canMove && len > 0.04) {
      _fwd.set(-Math.sin(this.localYaw), 0, -Math.cos(this.localYaw));
      _right.set(Math.cos(this.localYaw), 0, -Math.sin(this.localYaw));
      _move
        .set(0, 0, 0)
        .addScaledVector(_fwd, -moveZ)
        .addScaledVector(_right, moveX);
      if (_move.lengthSq() > 0.0001) {
        _move.normalize();
        this.localPos.x += _move.x * speed * dt;
        this.localPos.z += _move.z * speed * dt;
      }
      this.localMoving = true;
      this.localSprinting = sprinting;
    } else {
      this.localMoving = false;
      this.localSprinting = false;
    }

    // Gravity & jumping
    if (!this.localGrounded) {
      this.localVelY -= 14.5 * dt;
      this.localPos.y += this.localVelY * dt;
      if (this.localPos.y <= 0) {
        this.localPos.y = 0;
        this.localVelY = 0;
        this.localGrounded = true;
        const surf = getRoomAt(this.localPos.x, this.localPos.z)?.floor ?? 'carpet';
        this.audio.playFootstep(this.localPos.x, 0, this.localPos.z, surf, true);
      }
    }

    // Solid collisions against walls & props
    for (const box of this.staticColliders) {
      resolveCircleAABB(this.localPos, PLAYER_RADIUS, box);
    }

    // Solid collisions against closed/locked doors
    for (const dv of this.doors.values()) {
      if (!dv.isOpen || Date.now() < dv.lockedUntil) {
        resolveCircleAABB(this.localPos, PLAYER_RADIUS, dv.collider);
      }
    }

    // Solid collisions against OTHER alive players (never walk through anyone!)
    if (this.localAlive) {
      for (const actor of this.remotes.values()) {
        if (!actor.state.alive) continue;
        resolveCircleCircle(this.localPos, actor.mesh.root.position, PLAYER_RADIUS * 2.1);
      }
    }

    // Clamp to mansion perimeter
    this.localPos.x = THREE.MathUtils.clamp(this.localPos.x, -MAP_HALF_W + 0.5, MAP_HALF_W - 0.5);
    this.localPos.z = THREE.MathUtils.clamp(this.localPos.z, -MAP_HALF_D + 0.5, MAP_HALF_D - 0.5);

    // Subtle head bob & local footsteps
    let bobY = 0;
    if (this.localMoving && this.localGrounded) {
      const freq = this.localSprinting ? 12.2 : 8.1;
      this.headBobPhase += dt * freq;
      bobY = Math.sin(this.headBobPhase) * (this.localSprinting ? 0.065 : 0.038);

      this.stepAccum += dt * (this.localSprinting ? 3.1 : 2.0);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        const silentStep = Date.now() < this.speedBoostUntil && this.localRole === 'killer';
        if (!silentStep) {
          const surf = getRoomAt(this.localPos.x, this.localPos.z)?.floor ?? 'carpet';
          this.audio.playFootstep(this.localPos.x, 0, this.localPos.z, surf, this.localSprinting);
        }
      }
    } else {
      this.headBobPhase = 0;
      this.stepAccum = 0.65;
    }

    this.camera.position.set(
      this.localPos.x,
      this.localPos.y + EYE_HEIGHT + bobY,
      this.localPos.z,
    );
    this.camera.rotation.y = this.localYaw;
    this.camera.rotation.x = this.localPitch;

    this.audio.updateListener(
      this.localPos.x,
      this.localPos.y + EYE_HEIGHT,
      this.localPos.z,
      this.localYaw,
    );
  }

  private updateDoors(dt: number) {
    const now = Date.now();
    for (const dv of this.doors.values()) {
      const locked = now < dv.lockedUntil;
      dv.lockBar.visible = locked;
      const targetAngle =
        dv.isOpen && !locked ? (Math.PI / 2) * dv.def.hingeSide * 0.96 : 0;
      dv.currentAngle = THREE.MathUtils.damp(dv.currentAngle, targetAngle, 9, dt);
      dv.pivot.rotation.y = dv.currentAngle;
    }
  }

  private updateRemotes(dt: number) {
    for (const [id, actor] of this.remotes.entries()) {
      const pos = actor.mesh.root.position;
      pos.x = THREE.MathUtils.damp(pos.x, actor.targetX, 12, dt);
      pos.y = THREE.MathUtils.damp(pos.y, actor.targetY, 12, dt);
      pos.z = THREE.MathUtils.damp(pos.z, actor.targetZ, 12, dt);

      // Smooth angle wrap
      let diff = actor.targetYaw - actor.mesh.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.mesh.root.rotation.y += diff * Math.min(1, dt * 12);

      updateCharacterAnimation(
        actor.mesh,
        dt,
        actor.state.moving,
        actor.state.sprinting,
        actor.state.grounded,
        actor.state.alive,
        actor.state.arrested,
        actor.state.speaking,
        actor.state.pitch,
        actor.state.flashlightOn,
      );

      // Spatial voice chat position update
      this.audio.updatePeerPosition(id, pos.x, pos.y, pos.z);

      // Remote player footsteps strictly <= 7m!
      if (actor.state.alive && actor.state.moving && actor.state.grounded) {
        actor.stepAccum += dt * (actor.state.sprinting ? 3.1 : 2.0);
        if (actor.stepAccum >= 1) {
          actor.stepAccum = 0;
          const surf = getRoomAt(pos.x, pos.z)?.floor ?? 'carpet';
          this.audio.playFootstep(pos.x, pos.y, pos.z, surf, actor.state.sprinting);
        }
      }
    }
  }

  private emitNearbyContext(now: number) {
    let bestDoor: NearbyContext['door'] = null;
    let bestDoorDist = 2.9;
    for (const dv of this.doors.values()) {
      const d = Math.hypot(this.localPos.x - dv.def.x, this.localPos.z - dv.def.z);
      if (d < bestDoorDist) {
        bestDoorDist = d;
        bestDoor = {
          id: dv.def.id,
          label: dv.def.label,
          isOpen: dv.isOpen,
          lockedSecs: dv.lockedUntil > now ? Math.ceil((dv.lockedUntil - now) / 1000) : 0,
        };
      }
    }

    let bestTask: NearbyContext['task'] = null;
    if (this.localRole !== 'killer' && this.localAlive && !this.localArrested) {
      let bestTaskDist = 3.0;
      for (const task of this.tasks) {
        if (task.completed) continue;
        const spot = TASK_SPOTS.find((s) => s.id === task.id);
        if (!spot) continue;
        const d = Math.hypot(this.localPos.x - spot.x, this.localPos.z - spot.z);
        if (d < bestTaskDist) {
          bestTaskDist = d;
          bestTask = { id: task.id, label: task.label, roomName: task.roomName, kind: task.kind };
        }
      }
    }

    const breakerDist = Math.hypot(this.localPos.x - BREAKER_POS.x, this.localPos.z - BREAKER_POS.z);
    const breaker: NearbyContext['breaker'] =
      breakerDist < 3.0
        ? {
            near: true,
            lightsOn: this.lightsOn,
            canFix: this.localRole === 'usta' && !this.lightsOn,
          }
        : null;

    let playerTarget: NearbyContext['playerTarget'] = null;
    if (this.localAlive && !this.localArrested && (this.localRole === 'killer' || this.localRole === 'police')) {
      let bestDist = this.localRole === 'police' ? 3.4 : 3.0;
      for (const actor of this.remotes.values()) {
        if (!actor.state.alive || actor.state.arrested) continue;
        const d = Math.hypot(
          this.localPos.x - actor.mesh.root.position.x,
          this.localPos.z - actor.mesh.root.position.z,
        );
        if (d < bestDist) {
          bestDist = d;
          playerTarget = { id: actor.state.id, name: actor.state.name, dist: d };
        }
      }
    }

    this.onNearbyChange({
      locationName: getLocationNameAt(this.localPos.x, this.localPos.z),
      door: bestDoor,
      task: bestTask,
      breaker,
      playerTarget,
      fps: this.currentFps,
    });
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // FPS counter
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    this.stepPhysics(dt);
    this.updateDoors(dt);
    this.updateRemotes(dt);

    // Animate breaker lever & task gems
    const leverTarget = this.lightsOn ? -0.45 : 0.48;
    this.breakerLever.rotation.x = THREE.MathUtils.damp(this.breakerLever.rotation.x, leverTarget, 10, dt);

    const tSec = now * 0.002;
    const showTasks = this.localRole !== 'killer';
    for (const marker of this.taskMarkers.values()) {
      marker.visible = showTasks;
      const gem = marker.getObjectByName('gem');
      if (gem) {
        gem.rotation.y = tSec;
        gem.position.y = 1.2 + Math.sin(tSec * 2) * 0.12;
      }
    }

    // Subtle flashlight flicker during blackout
    if (!this.lightsOn && this.localFlashlightOn) {
      this.flashlight.intensity = 15.2 + Math.sin(tSec * 14) * 0.7;
    }

    // Throttle network transform updates to ~18Hz for silky multiplayer & low battery use
    if (now - this.lastMoveSendAt >= 55) {
      this.lastMoveSendAt = now;
      this.onMoveEmit({
        x: Number(this.localPos.x.toFixed(2)),
        y: Number(this.localPos.y.toFixed(2)),
        z: Number(this.localPos.z.toFixed(2)),
        yaw: Number(this.localYaw.toFixed(3)),
        pitch: Number(this.localPitch.toFixed(3)),
        moving: this.localMoving,
        sprinting: this.localSprinting,
        grounded: this.localGrounded,
        flashlightOn: this.localFlashlightOn,
      });
    }

    // Throttle HUD nearby checks to ~10Hz
    if (now - this.lastHudEmitAt >= 100) {
      this.lastHudEmitAt = now;
      this.emitNearbyContext(Date.now());
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    for (const actor of this.remotes.values()) {
      actor.mesh.dispose();
    }
    this.remotes.clear();
    this.textures.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
