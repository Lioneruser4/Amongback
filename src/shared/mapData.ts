import type { TaskKind } from './types.ts';

export type FloorStyle = 'carpet' | 'tile' | 'concrete' | 'wood';
export type AcousticZone = 'corridor' | 'small_room' | 'large_hall' | 'tiled';

export interface WallRect {
  x: number; // center X
  z: number; // center Z
  w: number; // width along X
  d: number; // depth along Z
  h?: number; // default WALL_HEIGHT
  style?: 'yellow' | 'concrete' | 'tile' | 'dark_wood';
}

export interface DoorDef {
  id: string;
  label: string;
  roomId: string;
  // Doorway center
  x: number;
  z: number;
  axis: 'x' | 'z'; // 'x' means wall runs along X (door blocks Z travel)
  width: number; // opening width
  hingeSide: 1 | -1;
}

export interface PropDef {
  id: string;
  kind:
    | 'desk'
    | 'chair'
    | 'shelf'
    | 'crate'
    | 'sofa'
    | 'coffee_table'
    | 'plant'
    | 'cabinet'
    | 'vending'
    | 'fridge'
    | 'counter'
    | 'dining_table'
    | 'bookshelf'
    | 'conference_table'
    | 'boiler'
    | 'server_rack'
    | 'locker'
    | 'trash_bin'
    | 'sink';
  x: number;
  z: number;
  rotY: number;
  w: number; // collider width (world X after rot)
  d: number; // collider depth (world Z after rot)
  h: number;
  color?: string;
}

export interface PaintingDef {
  x: number;
  y: number;
  z: number;
  rotY: number;
  seed: number;
}

export interface TaskSpotDef {
  id: string;
  roomId: string;
  roomName: string;
  label: string;
  kind: TaskKind;
  x: number;
  z: number;
}

export interface RoomZone {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor: FloorStyle;
  acoustic: AcousticZone;
  lightIntensity?: number;
}

export const MAP_HALF_W = 24; // total width 48m (-24 .. +24)
export const MAP_HALF_D = 20; // total depth 40m (-20 .. +20)
export const WALL_HEIGHT = 3.4;
export const WALL_THICK = 0.36;
export const DOOR_HEIGHT = 2.35;
export const DOOR_WIDTH = 1.65;
export const PLAYER_RADIUS = 0.36;
export const PLAYER_HEIGHT = 1.72;
export const EYE_HEIGHT = 1.54;
export const VOICE_MAX_DISTANCE = 7.0; // Strict 7 meter cutoff

// Breaker box location (ONLY Usta can restore when killer cuts lights)
export const BREAKER_POS = { x: -20.5, y: 1.45, z: -15.8 };

export const ROOM_ZONES: RoomZone[] = [
  // Outer wings
  { id: 'electrical', name: 'Şartel Odası', minX: -24, maxX: -12, minZ: -20, maxZ: -8, floor: 'concrete', acoustic: 'small_room', lightIntensity: 0.9 },
  { id: 'storage', name: 'Depo', minX: -24, maxX: -12, minZ: -8, maxZ: 6, floor: 'concrete', acoustic: 'large_hall', lightIntensity: 0.85 },
  { id: 'boiler', name: 'Kazan Dairesi', minX: -24, maxX: -12, minZ: 6, maxZ: 20, floor: 'concrete', acoustic: 'large_hall', lightIntensity: 0.78 },

  { id: 'office', name: 'Ofis A', minX: 12, maxX: 24, minZ: -20, maxZ: -6, floor: 'carpet', acoustic: 'large_hall', lightIntensity: 1.05 },
  { id: 'library', name: 'Kütüphane', minX: 12, maxX: 24, minZ: -6, maxZ: 8, floor: 'wood', acoustic: 'small_room', lightIntensity: 0.95 },
  { id: 'security', name: 'Güvenlik', minX: 12, maxX: 24, minZ: 8, maxZ: 20, floor: 'tile', acoustic: 'small_room', lightIntensity: 1.0 },

  // Center top/bottom rooms
  { id: 'kitchen', name: 'Mutfak', minX: -8, maxX: 8, minZ: -20, maxZ: -10, floor: 'tile', acoustic: 'tiled', lightIntensity: 1.1 },
  { id: 'conference', name: 'Toplantı', minX: -8, maxX: 8, minZ: 10, maxZ: 20, floor: 'carpet', acoustic: 'small_room', lightIntensity: 1.0 },

  // Center atrium & utility
  { id: 'atrium', name: 'Ana Salon', minX: -8, maxX: 8, minZ: -6, maxZ: 6, floor: 'carpet', acoustic: 'large_hall', lightIntensity: 1.15 },

  // Utility restroom inset
  { id: 'utility', name: 'Tesisat / WC', minX: -4, maxX: 4, minZ: -6, maxZ: -2, floor: 'tile', acoustic: 'tiled', lightIntensity: 0.95 },
];

// Build wall segments cleanly with gaps for every doorway
function makeWallX(z: number, x1: number, x2: number, doorCenterX?: number, doorW = DOOR_WIDTH, style: WallRect['style'] = 'yellow'): WallRect[] {
  if (doorCenterX === undefined) {
    return [{ x: (x1 + x2) / 2, z, w: x2 - x1, d: WALL_THICK, style }];
  }
  const gapL = doorCenterX - doorW / 2;
  const gapR = doorCenterX + doorW / 2;
  const out: WallRect[] = [];
  if (gapL > x1 + 0.05) {
    out.push({ x: (x1 + gapL) / 2, z, w: gapL - x1, d: WALL_THICK, style });
  }
  if (x2 > gapR + 0.05) {
    out.push({ x: (gapR + x2) / 2, z, w: x2 - gapR, d: WALL_THICK, style });
  }
  return out;
}

function makeWallZ(x: number, z1: number, z2: number, doorCenterZ?: number, doorW = DOOR_WIDTH, style: WallRect['style'] = 'yellow'): WallRect[] {
  if (doorCenterZ === undefined) {
    return [{ x, z: (z1 + z2) / 2, w: WALL_THICK, d: z2 - z1, style }];
  }
  const gapT = doorCenterZ - doorW / 2;
  const gapB = doorCenterZ + doorW / 2;
  const out: WallRect[] = [];
  if (gapT > z1 + 0.05) {
    out.push({ x, z: (z1 + gapT) / 2, w: WALL_THICK, d: gapT - z1, style });
  }
  if (z2 > gapB + 0.05) {
    out.push({ x, z: (gapB + z2) / 2, w: WALL_THICK, d: z2 - gapB, style });
  }
  return out;
}

// 12 interactive hinged doors
export const DOORS: DoorDef[] = [
  { id: 'd_elec', label: 'Şartel Odası', roomId: 'electrical', x: -12, z: -13.5, axis: 'z', width: DOOR_WIDTH, hingeSide: 1 },
  { id: 'd_storage', label: 'Depo', roomId: 'storage', x: -12, z: -1.5, axis: 'z', width: DOOR_WIDTH, hingeSide: -1 },
  { id: 'd_boiler', label: 'Kazan Dairesi', roomId: 'boiler', x: -12, z: 12.5, axis: 'z', width: DOOR_WIDTH, hingeSide: 1 },

  { id: 'd_office', label: 'Ofis A', roomId: 'office', x: 12, z: -12.5, axis: 'z', width: DOOR_WIDTH, hingeSide: -1 },
  { id: 'd_library', label: 'Kütüphane', roomId: 'library', x: 12, z: 1.0, axis: 'z', width: DOOR_WIDTH, hingeSide: 1 },
  { id: 'd_security', label: 'Güvenlik', roomId: 'security', x: 12, z: 13.5, axis: 'z', width: DOOR_WIDTH, hingeSide: -1 },

  { id: 'd_kitchen', label: 'Mutfak', roomId: 'kitchen', x: 0, z: -10, axis: 'x', width: DOOR_WIDTH, hingeSide: 1 },
  { id: 'd_conference', label: 'Toplantı', roomId: 'conference', x: 0, z: 10, axis: 'x', width: DOOR_WIDTH, hingeSide: -1 },

  { id: 'd_atrium_w', label: 'Ana Salon (Batı)', roomId: 'atrium', x: -8, z: 0.5, axis: 'z', width: DOOR_WIDTH, hingeSide: 1 },
  { id: 'd_atrium_e', label: 'Ana Salon (Doğu)', roomId: 'atrium', x: 8, z: 0.5, axis: 'z', width: DOOR_WIDTH, hingeSide: -1 },
  { id: 'd_atrium_n', label: 'Ana Salon (Kuzey)', roomId: 'atrium', x: -6, z: -6, axis: 'x', width: DOOR_WIDTH, hingeSide: 1 },
  { id: 'd_atrium_s', label: 'Ana Salon (Güney)', roomId: 'atrium', x: 6, z: 6, axis: 'x', width: DOOR_WIDTH, hingeSide: -1 },
];

export const WALLS: WallRect[] = [
  // Outer perimeter walls
  { x: 0, z: -MAP_HALF_D, w: MAP_HALF_W * 2 + WALL_THICK, d: WALL_THICK, style: 'yellow' },
  { x: 0, z: MAP_HALF_D, w: MAP_HALF_W * 2 + WALL_THICK, d: WALL_THICK, style: 'yellow' },
  { x: -MAP_HALF_W, z: 0, w: WALL_THICK, d: MAP_HALF_D * 2 + WALL_THICK, style: 'yellow' },
  { x: MAP_HALF_W, z: 0, w: WALL_THICK, d: MAP_HALF_D * 2 + WALL_THICK, style: 'yellow' },

  // West wing spine (x = -12) with 3 doors + corridor openings kept closed into rooms
  ...makeWallZ(-12, -20, -8, -13.5, DOOR_WIDTH, 'concrete'),
  ...makeWallZ(-12, -8, 6, -1.5, DOOR_WIDTH, 'yellow'),
  ...makeWallZ(-12, 6, 20, 12.5, DOOR_WIDTH, 'concrete'),
  // West wing dividers
  ...makeWallX(-8, -24, -12, undefined, DOOR_WIDTH, 'concrete'),
  ...makeWallX(6, -24, -12, undefined, DOOR_WIDTH, 'concrete'),

  // East wing spine (x = +12) with 3 doors
  ...makeWallZ(12, -20, -6, -12.5, DOOR_WIDTH, 'yellow'),
  ...makeWallZ(12, -6, 8, 1.0, DOOR_WIDTH, 'dark_wood'),
  ...makeWallZ(12, 8, 20, 13.5, DOOR_WIDTH, 'tile'),
  // East wing dividers
  ...makeWallX(-6, 12, 24, undefined, DOOR_WIDTH, 'yellow'),
  ...makeWallX(8, 12, 24, undefined, DOOR_WIDTH, 'yellow'),

  // Kitchen (top center: x -8..8, z -20..-10)
  ...makeWallZ(-8, -20, -10, undefined, DOOR_WIDTH, 'tile'),
  ...makeWallZ(8, -20, -10, undefined, DOOR_WIDTH, 'tile'),
  ...makeWallX(-10, -8, 8, 0, DOOR_WIDTH, 'tile'),

  // Conference room (bottom center: x -8..8, z 10..20)
  ...makeWallZ(-8, 10, 20, undefined, DOOR_WIDTH, 'dark_wood'),
  ...makeWallZ(8, 10, 20, undefined, DOOR_WIDTH, 'dark_wood'),
  ...makeWallX(10, -8, 8, 0, DOOR_WIDTH, 'dark_wood'),

  // Central Atrium (x -8..8, z -6..6)
  ...makeWallX(-6, -8, 8, -6, DOOR_WIDTH, 'yellow'),
  ...makeWallX(6, -8, 8, 6, DOOR_WIDTH, 'yellow'),
  ...makeWallZ(-8, -6, 6, 0.5, DOOR_WIDTH, 'yellow'),
  ...makeWallZ(8, -6, 6, 0.5, DOOR_WIDTH, 'yellow'),

  // Inner pillars / backrooms partition baffles inside atrium & corridors for eerie sightlines
  { x: -1.6, z: -2.2, w: 0.55, d: 2.2, style: 'yellow' },
  { x: 2.2, z: 2.2, w: 2.2, d: 0.55, style: 'yellow' },
  // Corridor pillars (west & east main hallways)
  { x: -10, z: -8, w: 0.5, d: 0.5, style: 'yellow' },
  { x: -10, z: 8, w: 0.5, d: 0.5, style: 'yellow' },
  { x: 10, z: -8, w: 0.5, d: 0.5, style: 'yellow' },
  { x: 10, z: 8, w: 0.5, d: 0.5, style: 'yellow' },
];

// Doorway header lintels (visual only, placed above DOOR_HEIGHT)
export const DOOR_LINTELS: WallRect[] = DOORS.map((d) => ({
  x: d.x,
  z: d.z,
  w: d.axis === 'x' ? d.width : WALL_THICK,
  d: d.axis === 'z' ? d.width : WALL_THICK,
  h: WALL_HEIGHT - DOOR_HEIGHT,
  style: 'yellow',
}));

// Static furniture & props (placed carefully clear of door swing zones!)
export const PROPS: PropDef[] = [
  // Atrium (center hub)
  { id: 'p_sofa1', kind: 'sofa', x: -3.6, z: 3.8, rotY: Math.PI / 2, w: 1.0, d: 2.4, h: 0.9, color: '#6b4f3a' },
  { id: 'p_coffee', kind: 'coffee_table', x: -1.8, z: 3.8, rotY: 0, w: 1.1, d: 1.5, h: 0.5 },
  { id: 'p_plant1', kind: 'plant', x: 6.4, z: -4.4, rotY: 0, w: 0.8, d: 0.8, h: 1.5 },
  { id: 'p_plant2', kind: 'plant', x: -6.4, z: 4.6, rotY: 0, w: 0.8, d: 0.8, h: 1.4 },
  { id: 'p_desk_rec', kind: 'desk', x: 3.6, z: -3.2, rotY: 0, w: 2.0, d: 0.9, h: 0.85 },
  { id: 'p_chair_rec', kind: 'chair', x: 3.6, z: -4.2, rotY: 0, w: 0.65, d: 0.65, h: 1.0 },
  { id: 'p_trash_a', kind: 'trash_bin', x: 5.2, z: -3.2, rotY: 0, w: 0.5, d: 0.5, h: 0.7 },

  // Electrical / Breaker Room (NW)
  { id: 'p_srv1', kind: 'server_rack', x: -21.8, z: -10.4, rotY: Math.PI / 2, w: 0.9, d: 1.2, h: 2.1 },
  { id: 'p_srv2', kind: 'server_rack', x: -21.8, z: -12.0, rotY: Math.PI / 2, w: 0.9, d: 1.2, h: 2.1 },
  { id: 'p_crate_e1', kind: 'crate', x: -16.5, z: -18.2, rotY: 0.1, w: 1.1, d: 1.1, h: 1.0 },
  { id: 'p_crate_e2', kind: 'crate', x: -15.2, z: -18.2, rotY: -0.05, w: 1.0, d: 1.0, h: 0.9 },

  // Storage (W center)
  { id: 'p_shelf1', kind: 'shelf', x: -21.0, z: -4.5, rotY: 0, w: 2.6, d: 0.85, h: 2.2 },
  { id: 'p_shelf2', kind: 'shelf', x: -21.0, z: -1.0, rotY: 0, w: 2.6, d: 0.85, h: 2.2 },
  { id: 'p_shelf3', kind: 'shelf', x: -21.0, z: 2.8, rotY: 0, w: 2.6, d: 0.85, h: 2.2 },
  { id: 'p_crate_s1', kind: 'crate', x: -16.5, z: 3.4, rotY: 0.2, w: 1.2, d: 1.2, h: 1.1 },
  { id: 'p_crate_s2', kind: 'crate', x: -15.2, z: -5.8, rotY: 0, w: 1.1, d: 1.1, h: 0.95 },

  // Boiler Room (SW)
  { id: 'p_boiler1', kind: 'boiler', x: -20.5, z: 14.5, rotY: 0, w: 2.2, d: 2.2, h: 2.6 },
  { id: 'p_boiler2', kind: 'boiler', x: -20.5, z: 10.2, rotY: 0, w: 1.8, d: 1.8, h: 2.4 },
  { id: 'p_locker_b', kind: 'locker', x: -15.5, z: 18.8, rotY: 0, w: 1.8, d: 0.7, h: 2.0 },
  { id: 'p_trash_b', kind: 'trash_bin', x: -14.2, z: 8.5, rotY: 0, w: 0.5, d: 0.5, h: 0.7 },

  // Office A (NE)
  { id: 'p_desk_o1', kind: 'desk', x: 18.5, z: -15.5, rotY: 0, w: 2.0, d: 0.95, h: 0.82 },
  { id: 'p_chair_o1', kind: 'chair', x: 18.5, z: -16.6, rotY: 0, w: 0.65, d: 0.65, h: 1.0 },
  { id: 'p_desk_o2', kind: 'desk', x: 18.5, z: -10.5, rotY: 0, w: 2.0, d: 0.95, h: 0.82 },
  { id: 'p_chair_o2', kind: 'chair', x: 18.5, z: -9.4, rotY: Math.PI, w: 0.65, d: 0.65, h: 1.0 },
  { id: 'p_cab_o1', kind: 'cabinet', x: 22.8, z: -17.5, rotY: -Math.PI / 2, w: 0.8, d: 1.6, h: 1.5 },
  { id: 'p_cab_o2', kind: 'cabinet', x: 22.8, z: -14.8, rotY: -Math.PI / 2, w: 0.8, d: 1.6, h: 1.5 },
  { id: 'p_plant_o', kind: 'plant', x: 22.6, z: -8.0, rotY: 0, w: 0.8, d: 0.8, h: 1.5 },

  // Library (E center)
  { id: 'p_bs1', kind: 'bookshelf', x: 22.6, z: -3.2, rotY: -Math.PI / 2, w: 0.7, d: 2.4, h: 2.3 },
  { id: 'p_bs2', kind: 'bookshelf', x: 22.6, z: 0.8, rotY: -Math.PI / 2, w: 0.7, d: 2.4, h: 2.3 },
  { id: 'p_bs3', kind: 'bookshelf', x: 22.6, z: 4.8, rotY: -Math.PI / 2, w: 0.7, d: 2.4, h: 2.3 },
  { id: 'p_table_l', kind: 'dining_table', x: 17.5, z: 1.0, rotY: 0, w: 1.8, d: 2.8, h: 0.82 },

  // Security Room (SE)
  { id: 'p_sec_desk', kind: 'desk', x: 19.2, z: 17.5, rotY: 0, w: 3.4, d: 1.0, h: 0.86 },
  { id: 'p_sec_chair', kind: 'chair', x: 19.2, z: 16.3, rotY: 0, w: 0.65, d: 0.65, h: 1.0 },
  { id: 'p_locker_s', kind: 'locker', x: 22.8, z: 11.8, rotY: -Math.PI / 2, w: 0.7, d: 2.0, h: 2.0 },
  { id: 'p_srv_s', kind: 'server_rack', x: 15.2, z: 18.2, rotY: 0, w: 1.2, d: 0.9, h: 2.1 },

  // Kitchen (N center)
  { id: 'p_cnt1', kind: 'counter', x: -4.8, z: -18.8, rotY: 0, w: 3.8, d: 0.95, h: 0.95 },
  { id: 'p_cnt2', kind: 'counter', x: 2.2, z: -18.8, rotY: 0, w: 3.4, d: 0.95, h: 0.95 },
  { id: 'p_fridge', kind: 'fridge', x: 6.4, z: -18.6, rotY: 0, w: 1.1, d: 1.0, h: 2.15 },
  { id: 'p_vend', kind: 'vending', x: -6.8, z: -15.0, rotY: Math.PI / 2, w: 0.9, d: 1.2, h: 2.0 },
  { id: 'p_dt', kind: 'dining_table', x: 0.0, z: -14.2, rotY: 0, w: 2.6, d: 1.3, h: 0.82 },
  { id: 'p_trash_k', kind: 'trash_bin', x: 5.5, z: -12.0, rotY: 0, w: 0.55, d: 0.55, h: 0.75 },

  // Conference Room (S center)
  { id: 'p_conf', kind: 'conference_table', x: 0.0, z: 15.2, rotY: 0, w: 4.8, d: 1.9, h: 0.82 },
  { id: 'p_chair_c1', kind: 'chair', x: -1.6, z: 13.7, rotY: 0, w: 0.65, d: 0.65, h: 0.98 },
  { id: 'p_chair_c2', kind: 'chair', x: 0.0, z: 13.7, rotY: 0, w: 0.65, d: 0.65, h: 0.98 },
  { id: 'p_chair_c3', kind: 'chair', x: 1.6, z: 13.7, rotY: 0, w: 0.65, d: 0.65, h: 0.98 },
  { id: 'p_chair_c4', kind: 'chair', x: -1.6, z: 16.7, rotY: Math.PI, w: 0.65, d: 0.65, h: 0.98 },
  { id: 'p_chair_c5', kind: 'chair', x: 1.6, z: 16.7, rotY: Math.PI, w: 0.65, d: 0.65, h: 0.98 },
  { id: 'p_plant_c', kind: 'plant', x: -6.4, z: 18.2, rotY: 0, w: 0.8, d: 0.8, h: 1.5 },
  { id: 'p_sink_u', kind: 'sink', x: 6.4, z: 18.8, rotY: 0, w: 1.4, d: 0.75, h: 0.92 },
];

export const PAINTINGS: PaintingDef[] = [
  { x: 0, y: 1.85, z: -19.72, rotY: 0, seed: 1 },
  { x: -11.72, y: 1.85, z: -4.5, rotY: Math.PI / 2, seed: 2 },
  { x: 11.72, y: 1.85, z: 4.5, rotY: -Math.PI / 2, seed: 3 },
  { x: 0, y: 1.85, z: 19.72, rotY: Math.PI, seed: 4 },
  { x: 7.72, y: 1.85, z: -2.2, rotY: -Math.PI / 2, seed: 5 },
  { x: -7.72, y: 1.85, z: -2.8, rotY: Math.PI / 2, seed: 6 },
];

export const TASK_SPOTS: TaskSpotDef[] = [
  { id: 't_boxes', roomId: 'storage', roomName: 'Depo', label: 'Kutuları Raflara Diz', kind: 'boxes', x: -18.5, z: -2.8 },
  { id: 't_wires', roomId: 'electrical', roomName: 'Şartel Odası', label: 'Kabloları Bağla', kind: 'wires', x: -18.5, z: -17.2 },
  { id: 't_pressure', roomId: 'boiler', roomName: 'Kazan Dairesi', label: 'Basınç Vanasını Dengele', kind: 'pressure', x: -18.2, z: 14.5 },
  { id: 't_trash', roomId: 'kitchen', roomName: 'Mutfak', label: 'Çöpleri Topla', kind: 'trash', x: 5.5, z: -12.8 },
  { id: 't_spill', roomId: 'kitchen', roomName: 'Mutfak', label: 'Su Sızıntısını Temizle', kind: 'spill', x: -3.2, z: -16.8 },
  { id: 't_files', roomId: 'office', roomName: 'Ofis A', label: 'Dosyaları Sırala', kind: 'files', x: 18.5, z: -14.0 },
  { id: 't_books', roomId: 'library', roomName: 'Kütüphane', label: 'Kitapları Yerleştir', kind: 'books', x: 21.0, z: 0.8 },
  { id: 't_console', roomId: 'security', roomName: 'Güvenlik', label: 'Kamera Panelini Sıfırla', kind: 'console', x: 19.2, z: 16.0 },
  { id: 't_painting', roomId: 'conference', roomName: 'Toplantı', label: 'Tabloyu ve Masayı Düzelt', kind: 'painting', x: 0.0, z: 18.2 },
  { id: 't_breaker_check', roomId: 'atrium', roomName: 'Ana Salon', label: 'Resepsiyon Kaydını İşle', kind: 'breaker_check', x: 3.6, z: -2.0 },
];

// Spawn points distributed safely around the Atrium & adjoining corridors
export const SPAWN_POINTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: -3.8, z: -2.2, yaw: 0.4 },
  { x: 0.5, z: -0.5, yaw: -0.5 },
  { x: -0.8, z: 1.5, yaw: 0.1 },
  { x: 4.5, z: 0.5, yaw: -1.4 },
  { x: 0.8, z: 4.0, yaw: 2.8 },
  { x: -5.2, z: 0.2, yaw: 1.2 },
  { x: 2.5, z: -4.2, yaw: 0.8 },
  { x: -9.8, z: -4.0, yaw: 0.0 },
  { x: 9.8, z: -4.0, yaw: 0.0 },
  { x: -9.8, z: 4.0, yaw: Math.PI },
  { x: 9.8, z: 4.0, yaw: Math.PI },
  { x: 0.0, z: -8.0, yaw: 0.0 },
];

export function getRoomAt(x: number, z: number): RoomZone | null {
  for (const r of ROOM_ZONES) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return r;
    }
  }
  return null;
}

export function getAcousticAt(x: number, z: number): AcousticZone {
  const room = getRoomAt(x, z);
  return room ? room.acoustic : 'corridor';
}

export function getLocationNameAt(x: number, z: number): string {
  const room = getRoomAt(x, z);
  return room ? room.name : 'Sarı Koridor';
}

// Shared collision helper (Circle vs AABB)
export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function getStaticColliders(): AABB2D[] {
  const list: AABB2D[] = [];
  for (const w of WALLS) {
    list.push({
      minX: w.x - w.w / 2,
      maxX: w.x + w.w / 2,
      minZ: w.z - w.d / 2,
      maxZ: w.z + w.d / 2,
    });
  }
  for (const p of PROPS) {
    list.push({
      minX: p.x - p.w / 2,
      maxX: p.x + p.w / 2,
      minZ: p.z - p.d / 2,
      maxZ: p.z + p.d / 2,
    });
  }
  return list;
}

export function getDoorCollider(door: DoorDef): AABB2D {
  const thick = 0.22;
  if (door.axis === 'x') {
    return {
      minX: door.x - door.width / 2,
      maxX: door.x + door.width / 2,
      minZ: door.z - thick / 2,
      maxZ: door.z + thick / 2,
    };
  }
  return {
    minX: door.x - thick / 2,
    maxX: door.x + thick / 2,
    minZ: door.z - door.width / 2,
    maxZ: door.z + door.width / 2,
  };
}

export function resolveCircleAABB(
  pos: { x: number; z: number },
  radius: number,
  box: AABB2D,
): boolean {
  const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return false;

  if (distSq > 0.000001) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    pos.x += (dx / dist) * push;
    pos.z += (dz / dist) * push;
  } else {
    // Center inside box — push out along shallowest axis
    const left = Math.abs(pos.x - box.minX);
    const right = Math.abs(box.maxX - pos.x);
    const top = Math.abs(pos.z - box.minZ);
    const bottom = Math.abs(box.maxZ - pos.z);
    const m = Math.min(left, right, top, bottom);
    if (m === left) pos.x = box.minX - radius;
    else if (m === right) pos.x = box.maxX + radius;
    else if (m === top) pos.z = box.minZ - radius;
    else pos.z = box.maxZ + radius;
  }
  return true;
}

export function resolveCircleCircle(
  pos: { x: number; z: number },
  other: { x: number; z: number },
  minDist: number,
): boolean {
  const dx = pos.x - other.x;
  const dz = pos.z - other.z;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return false;
  if (distSq > 0.000001) {
    const dist = Math.sqrt(distSq);
    const push = minDist - dist;
    pos.x += (dx / dist) * push;
    pos.z += (dz / dist) * push;
  } else {
    pos.x += minDist;
  }
  return true;
}
