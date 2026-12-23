// server.ts
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";

// src/shared/characters.ts
var CHARACTER_CATALOG = [
  { id: 0, name: "Kerem", tag: "Sar\u0131 Mont", skinColor: "#e2b48e", hairColor: "#2c221b", shirtColor: "#c9972c", pantsColor: "#2b3440", shoeColor: "#1e1b18", accentColor: "#e8d7a6", headgear: "beanie", accessory: "backpack", buildScale: 1, heightScale: 1 },
  { id: 1, name: "Defne", tag: "Zeytin Ceket", skinColor: "#efd0b6", hairColor: "#4c2f21", shirtColor: "#556845", pantsColor: "#282622", shoeColor: "#3b2d22", accentColor: "#d9c598", headgear: "glasses_hair", accessory: "scarf", buildScale: 0.94, heightScale: 0.96, hasGlasses: true, isLongHair: true },
  { id: 2, name: "Emir", tag: "Baretli Teknisyen", skinColor: "#d6a37c", hairColor: "#1d1a16", shirtColor: "#355470", pantsColor: "#2a3038", shoeColor: "#201c19", accentColor: "#e5a324", headgear: "hardhat", accessory: "toolbelt", buildScale: 1.06, heightScale: 1.02, hasBeard: true },
  { id: 3, name: "Zeynep", tag: "Bordo Kazak", skinColor: "#f2d2bc", hairColor: "#2a1a15", shirtColor: "#7a2f36", pantsColor: "#242730", shoeColor: "#1b1a1c", accentColor: "#e4d5c7", headgear: "beret", accessory: "satchel", buildScale: 0.93, heightScale: 0.95, isLongHair: true },
  { id: 4, name: "Burak", tag: "Gri Tak\u0131m", skinColor: "#e0b08a", hairColor: "#3a2d22", shirtColor: "#4f555c", pantsColor: "#2e3338", shoeColor: "#19191b", accentColor: "#a6332f", headgear: "none", accessory: "tie", buildScale: 1.04, heightScale: 1.05, hasGlasses: true },
  { id: 5, name: "Elif", tag: "Mavi Yelek", skinColor: "#ecc5a7", hairColor: "#66432a", shirtColor: "#3c6e8c", pantsColor: "#343a40", shoeColor: "#282320", accentColor: "#f0b84b", headgear: "cap", accessory: "vest", buildScale: 0.95, heightScale: 0.97 },
  { id: 6, name: "Mert", tag: "Lacivert Memur", skinColor: "#cf956c", hairColor: "#1f1a17", shirtColor: "#22364d", pantsColor: "#1b2430", shoeColor: "#111214", accentColor: "#d4b355", headgear: "police_cap", accessory: "badge", buildScale: 1.05, heightScale: 1.03 },
  { id: 7, name: "Selin", tag: "Krem Palto", skinColor: "#f3d6c1", hairColor: "#8d643d", shirtColor: "#b9aa8b", pantsColor: "#3d332a", shoeColor: "#463324", accentColor: "#6e4e34", headgear: "none", accessory: "coat", buildScale: 0.94, heightScale: 0.99, isLongHair: true },
  { id: 8, name: "Kaan", tag: "Turuncu \u0130\u015F Tulumu", skinColor: "#dba983", hairColor: "#2c2520", shirtColor: "#b85c27", pantsColor: "#3f3830", shoeColor: "#231e19", accentColor: "#d8e05a", headgear: "hardhat", accessory: "vest", buildScale: 1.08, heightScale: 1.01, hasBeard: true },
  { id: 9, name: "Ece", tag: "Mor Kulakl\u0131k", skinColor: "#e8c1a2", hairColor: "#241c24", shirtColor: "#5c416e", pantsColor: "#23202a", shoeColor: "#d8d4cc", accentColor: "#90c2b4", headgear: "headphones", accessory: "backpack", buildScale: 0.92, heightScale: 0.94 },
  { id: 10, name: "Arda", tag: "Ye\u015Fil Kap\xFC\u015Fon", skinColor: "#d8a682", hairColor: "#1d1915", shirtColor: "#335947", pantsColor: "#222624", shoeColor: "#32302d", accentColor: "#d9c9a3", headgear: "hood", accessory: "backpack", buildScale: 1.01, heightScale: 1 },
  { id: 11, name: "Melis", tag: "Beyaz \xD6nl\xFCk", skinColor: "#f0cdb5", hairColor: "#3e291d", shirtColor: "#d6d2c7", pantsColor: "#36414a", shoeColor: "#24292e", accentColor: "#3d8f82", headgear: "visor", accessory: "apron", buildScale: 0.95, heightScale: 0.98, isLongHair: true },
  { id: 12, name: "Ozan", tag: "Siyah \u015Eapka", skinColor: "#c78c62", hairColor: "#181513", shirtColor: "#2e2b29", pantsColor: "#1e1c1b", shoeColor: "#121110", accentColor: "#b58d3d", headgear: "fedora", accessory: "coat", buildScale: 1.03, heightScale: 1.06, hasBeard: true },
  { id: 13, name: "Ay\u015Fe", tag: "Terracotta Triko", skinColor: "#dfb08c", hairColor: "#2a1d14", shirtColor: "#a6543a", pantsColor: "#312c27", shoeColor: "#402c1e", accentColor: "#efe1c9", headgear: "bandana", accessory: "satchel", buildScale: 0.96, heightScale: 0.95, isLongHair: true },
  { id: 14, name: "Yusuf", tag: "Haki Saha", skinColor: "#be8359", hairColor: "#1c1816", shirtColor: "#6f6a46", pantsColor: "#353226", shoeColor: "#29231a", accentColor: "#c8b473", headgear: "cap", accessory: "toolbelt", buildScale: 1.07, heightScale: 1.02, hasBeard: true },
  { id: 15, name: "\u0130rem", tag: "G\xFCl Kurusu", skinColor: "#f4d9c6", hairColor: "#5c3424", shirtColor: "#9c6368", pantsColor: "#2d2b30", shoeColor: "#241e20", accentColor: "#e9d8cc", headgear: "glasses_hair", accessory: "scarf", buildScale: 0.93, heightScale: 0.96, hasGlasses: true },
  { id: 16, name: "Can", tag: "Teal Spor", skinColor: "#e4ba96", hairColor: "#402d1e", shirtColor: "#2c7178", pantsColor: "#272e33", shoeColor: "#d9d3c7", accentColor: "#f2b84b", headgear: "headphones", accessory: "none", buildScale: 0.99, heightScale: 1.03 },
  { id: 17, name: "Deniz", tag: "Hardal Kazak", skinColor: "#d39c73", hairColor: "#241b16", shirtColor: "#b8942e", pantsColor: "#262d36", shoeColor: "#2c221b", accentColor: "#f2ead4", headgear: "beanie", accessory: "scarf", buildScale: 0.97, heightScale: 0.99, hasGlasses: true },
  { id: 18, name: "Tar\u0131k", tag: "Deri Yelek", skinColor: "#ad724a", hairColor: "#151210", shirtColor: "#40342c", pantsColor: "#242322", shoeColor: "#171412", accentColor: "#8d9b9e", headgear: "bandana", accessory: "vest", buildScale: 1.09, heightScale: 1.04, hasBeard: true },
  { id: 19, name: "Buse", tag: "Krem \u015Eef", skinColor: "#efd0b8", hairColor: "#2c2019", shirtColor: "#ded7c5", pantsColor: "#3a342e", shoeColor: "#241f1b", accentColor: "#9e3630", headgear: "beret", accessory: "apron", buildScale: 0.94, heightScale: 0.95 },
  { id: 20, name: "Sinan", tag: "Gece Gardiyan\u0131", skinColor: "#d8a680", hairColor: "#29221d", shirtColor: "#2b383d", pantsColor: "#1c2426", shoeColor: "#141718", accentColor: "#c9a646", headgear: "cap", accessory: "badge", buildScale: 1.06, heightScale: 1.07, hasBeard: true },
  { id: 21, name: "Nil", tag: "Mint H\u0131rka", skinColor: "#f3d6c2", hairColor: "#765134", shirtColor: "#5d9182", pantsColor: "#33302b", shoeColor: "#e2dcd0", accentColor: "#d7c39c", headgear: "none", accessory: "satchel", buildScale: 0.92, heightScale: 0.96, isLongHair: true },
  { id: 22, name: "Alper", tag: "K\u0131z\u0131l Mont", skinColor: "#e0b08a", hairColor: "#3a2217", shirtColor: "#8c3b2b", pantsColor: "#2b2b2b", shoeColor: "#1d1b18", accentColor: "#d4c39c", headgear: "hood", accessory: "toolbelt", buildScale: 1.02, heightScale: 1.01, hasGlasses: true },
  { id: 23, name: "G\xF6zde", tag: "\u0130ndigo Tak\u0131m", skinColor: "#cfa07a", hairColor: "#1e1815", shirtColor: "#39416e", pantsColor: "#232638", shoeColor: "#191a24", accentColor: "#e0c06c", headgear: "visor", accessory: "tie", buildScale: 0.96, heightScale: 0.99 }
];

// src/shared/mapData.ts
var MAP_HALF_W = 24;
var MAP_HALF_D = 20;
var WALL_HEIGHT = 3.4;
var WALL_THICK = 0.36;
var DOOR_HEIGHT = 2.35;
var DOOR_WIDTH = 1.65;
var PLAYER_RADIUS = 0.36;
var BREAKER_POS = { x: -20.5, y: 1.45, z: -15.8 };
var ROOM_ZONES = [
  // Outer wings
  { id: "electrical", name: "\u015Eartel Odas\u0131", minX: -24, maxX: -12, minZ: -20, maxZ: -8, floor: "concrete", acoustic: "small_room", lightIntensity: 0.9 },
  { id: "storage", name: "Depo", minX: -24, maxX: -12, minZ: -8, maxZ: 6, floor: "concrete", acoustic: "large_hall", lightIntensity: 0.85 },
  { id: "boiler", name: "Kazan Dairesi", minX: -24, maxX: -12, minZ: 6, maxZ: 20, floor: "concrete", acoustic: "large_hall", lightIntensity: 0.78 },
  { id: "office", name: "Ofis A", minX: 12, maxX: 24, minZ: -20, maxZ: -6, floor: "carpet", acoustic: "large_hall", lightIntensity: 1.05 },
  { id: "library", name: "K\xFCt\xFCphane", minX: 12, maxX: 24, minZ: -6, maxZ: 8, floor: "wood", acoustic: "small_room", lightIntensity: 0.95 },
  { id: "security", name: "G\xFCvenlik", minX: 12, maxX: 24, minZ: 8, maxZ: 20, floor: "tile", acoustic: "small_room", lightIntensity: 1 },
  // Center top/bottom rooms
  { id: "kitchen", name: "Mutfak", minX: -8, maxX: 8, minZ: -20, maxZ: -10, floor: "tile", acoustic: "tiled", lightIntensity: 1.1 },
  { id: "conference", name: "Toplant\u0131", minX: -8, maxX: 8, minZ: 10, maxZ: 20, floor: "carpet", acoustic: "small_room", lightIntensity: 1 },
  // Center atrium & utility
  { id: "atrium", name: "Ana Salon", minX: -8, maxX: 8, minZ: -6, maxZ: 6, floor: "carpet", acoustic: "large_hall", lightIntensity: 1.15 },
  // Utility restroom inset
  { id: "utility", name: "Tesisat / WC", minX: -4, maxX: 4, minZ: -6, maxZ: -2, floor: "tile", acoustic: "tiled", lightIntensity: 0.95 }
];
function makeWallX(z, x1, x2, doorCenterX, doorW = DOOR_WIDTH, style = "yellow") {
  if (doorCenterX === void 0) {
    return [{ x: (x1 + x2) / 2, z, w: x2 - x1, d: WALL_THICK, style }];
  }
  const gapL = doorCenterX - doorW / 2;
  const gapR = doorCenterX + doorW / 2;
  const out = [];
  if (gapL > x1 + 0.05) {
    out.push({ x: (x1 + gapL) / 2, z, w: gapL - x1, d: WALL_THICK, style });
  }
  if (x2 > gapR + 0.05) {
    out.push({ x: (gapR + x2) / 2, z, w: x2 - gapR, d: WALL_THICK, style });
  }
  return out;
}
function makeWallZ(x, z1, z2, doorCenterZ, doorW = DOOR_WIDTH, style = "yellow") {
  if (doorCenterZ === void 0) {
    return [{ x, z: (z1 + z2) / 2, w: WALL_THICK, d: z2 - z1, style }];
  }
  const gapT = doorCenterZ - doorW / 2;
  const gapB = doorCenterZ + doorW / 2;
  const out = [];
  if (gapT > z1 + 0.05) {
    out.push({ x, z: (z1 + gapT) / 2, w: WALL_THICK, d: gapT - z1, style });
  }
  if (z2 > gapB + 0.05) {
    out.push({ x, z: (gapB + z2) / 2, w: WALL_THICK, d: z2 - gapB, style });
  }
  return out;
}
var DOORS = [
  { id: "d_elec", label: "\u015Eartel Odas\u0131", roomId: "electrical", x: -12, z: -13.5, axis: "z", width: DOOR_WIDTH, hingeSide: 1 },
  { id: "d_storage", label: "Depo", roomId: "storage", x: -12, z: -1.5, axis: "z", width: DOOR_WIDTH, hingeSide: -1 },
  { id: "d_boiler", label: "Kazan Dairesi", roomId: "boiler", x: -12, z: 12.5, axis: "z", width: DOOR_WIDTH, hingeSide: 1 },
  { id: "d_office", label: "Ofis A", roomId: "office", x: 12, z: -12.5, axis: "z", width: DOOR_WIDTH, hingeSide: -1 },
  { id: "d_library", label: "K\xFCt\xFCphane", roomId: "library", x: 12, z: 1, axis: "z", width: DOOR_WIDTH, hingeSide: 1 },
  { id: "d_security", label: "G\xFCvenlik", roomId: "security", x: 12, z: 13.5, axis: "z", width: DOOR_WIDTH, hingeSide: -1 },
  { id: "d_kitchen", label: "Mutfak", roomId: "kitchen", x: 0, z: -10, axis: "x", width: DOOR_WIDTH, hingeSide: 1 },
  { id: "d_conference", label: "Toplant\u0131", roomId: "conference", x: 0, z: 10, axis: "x", width: DOOR_WIDTH, hingeSide: -1 },
  { id: "d_atrium_w", label: "Ana Salon (Bat\u0131)", roomId: "atrium", x: -8, z: 0.5, axis: "z", width: DOOR_WIDTH, hingeSide: 1 },
  { id: "d_atrium_e", label: "Ana Salon (Do\u011Fu)", roomId: "atrium", x: 8, z: 0.5, axis: "z", width: DOOR_WIDTH, hingeSide: -1 },
  { id: "d_atrium_n", label: "Ana Salon (Kuzey)", roomId: "atrium", x: -6, z: -6, axis: "x", width: DOOR_WIDTH, hingeSide: 1 },
  { id: "d_atrium_s", label: "Ana Salon (G\xFCney)", roomId: "atrium", x: 6, z: 6, axis: "x", width: DOOR_WIDTH, hingeSide: -1 }
];
var WALLS = [
  // Outer perimeter walls
  { x: 0, z: -MAP_HALF_D, w: MAP_HALF_W * 2 + WALL_THICK, d: WALL_THICK, style: "yellow" },
  { x: 0, z: MAP_HALF_D, w: MAP_HALF_W * 2 + WALL_THICK, d: WALL_THICK, style: "yellow" },
  { x: -MAP_HALF_W, z: 0, w: WALL_THICK, d: MAP_HALF_D * 2 + WALL_THICK, style: "yellow" },
  { x: MAP_HALF_W, z: 0, w: WALL_THICK, d: MAP_HALF_D * 2 + WALL_THICK, style: "yellow" },
  // West wing spine (x = -12) with 3 doors + corridor openings kept closed into rooms
  ...makeWallZ(-12, -20, -8, -13.5, DOOR_WIDTH, "concrete"),
  ...makeWallZ(-12, -8, 6, -1.5, DOOR_WIDTH, "yellow"),
  ...makeWallZ(-12, 6, 20, 12.5, DOOR_WIDTH, "concrete"),
  // West wing dividers
  ...makeWallX(-8, -24, -12, void 0, DOOR_WIDTH, "concrete"),
  ...makeWallX(6, -24, -12, void 0, DOOR_WIDTH, "concrete"),
  // East wing spine (x = +12) with 3 doors
  ...makeWallZ(12, -20, -6, -12.5, DOOR_WIDTH, "yellow"),
  ...makeWallZ(12, -6, 8, 1, DOOR_WIDTH, "dark_wood"),
  ...makeWallZ(12, 8, 20, 13.5, DOOR_WIDTH, "tile"),
  // East wing dividers
  ...makeWallX(-6, 12, 24, void 0, DOOR_WIDTH, "yellow"),
  ...makeWallX(8, 12, 24, void 0, DOOR_WIDTH, "yellow"),
  // Kitchen (top center: x -8..8, z -20..-10)
  ...makeWallZ(-8, -20, -10, void 0, DOOR_WIDTH, "tile"),
  ...makeWallZ(8, -20, -10, void 0, DOOR_WIDTH, "tile"),
  ...makeWallX(-10, -8, 8, 0, DOOR_WIDTH, "tile"),
  // Conference room (bottom center: x -8..8, z 10..20)
  ...makeWallZ(-8, 10, 20, void 0, DOOR_WIDTH, "dark_wood"),
  ...makeWallZ(8, 10, 20, void 0, DOOR_WIDTH, "dark_wood"),
  ...makeWallX(10, -8, 8, 0, DOOR_WIDTH, "dark_wood"),
  // Central Atrium (x -8..8, z -6..6)
  ...makeWallX(-6, -8, 8, -6, DOOR_WIDTH, "yellow"),
  ...makeWallX(6, -8, 8, 6, DOOR_WIDTH, "yellow"),
  ...makeWallZ(-8, -6, 6, 0.5, DOOR_WIDTH, "yellow"),
  ...makeWallZ(8, -6, 6, 0.5, DOOR_WIDTH, "yellow"),
  // Inner pillars / backrooms partition baffles inside atrium & corridors for eerie sightlines
  { x: -1.6, z: -2.2, w: 0.55, d: 2.2, style: "yellow" },
  { x: 2.2, z: 2.2, w: 2.2, d: 0.55, style: "yellow" },
  // Corridor pillars (west & east main hallways)
  { x: -10, z: -8, w: 0.5, d: 0.5, style: "yellow" },
  { x: -10, z: 8, w: 0.5, d: 0.5, style: "yellow" },
  { x: 10, z: -8, w: 0.5, d: 0.5, style: "yellow" },
  { x: 10, z: 8, w: 0.5, d: 0.5, style: "yellow" }
];
var DOOR_LINTELS = DOORS.map((d) => ({
  x: d.x,
  z: d.z,
  w: d.axis === "x" ? d.width : WALL_THICK,
  d: d.axis === "z" ? d.width : WALL_THICK,
  h: WALL_HEIGHT - DOOR_HEIGHT,
  style: "yellow"
}));
var PROPS = [
  // Atrium (center hub)
  { id: "p_sofa1", kind: "sofa", x: -3.6, z: 3.8, rotY: Math.PI / 2, w: 1, d: 2.4, h: 0.9, color: "#6b4f3a" },
  { id: "p_coffee", kind: "coffee_table", x: -1.8, z: 3.8, rotY: 0, w: 1.1, d: 1.5, h: 0.5 },
  { id: "p_plant1", kind: "plant", x: 6.4, z: -4.4, rotY: 0, w: 0.8, d: 0.8, h: 1.5 },
  { id: "p_plant2", kind: "plant", x: -6.4, z: 4.6, rotY: 0, w: 0.8, d: 0.8, h: 1.4 },
  { id: "p_desk_rec", kind: "desk", x: 3.6, z: -3.2, rotY: 0, w: 2, d: 0.9, h: 0.85 },
  { id: "p_chair_rec", kind: "chair", x: 3.6, z: -4.2, rotY: 0, w: 0.65, d: 0.65, h: 1 },
  { id: "p_trash_a", kind: "trash_bin", x: 5.2, z: -3.2, rotY: 0, w: 0.5, d: 0.5, h: 0.7 },
  // Electrical / Breaker Room (NW)
  { id: "p_srv1", kind: "server_rack", x: -21.8, z: -10.4, rotY: Math.PI / 2, w: 0.9, d: 1.2, h: 2.1 },
  { id: "p_srv2", kind: "server_rack", x: -21.8, z: -12, rotY: Math.PI / 2, w: 0.9, d: 1.2, h: 2.1 },
  { id: "p_crate_e1", kind: "crate", x: -16.5, z: -18.2, rotY: 0.1, w: 1.1, d: 1.1, h: 1 },
  { id: "p_crate_e2", kind: "crate", x: -15.2, z: -18.2, rotY: -0.05, w: 1, d: 1, h: 0.9 },
  // Storage (W center)
  { id: "p_shelf1", kind: "shelf", x: -21, z: -4.5, rotY: 0, w: 2.6, d: 0.85, h: 2.2 },
  { id: "p_shelf2", kind: "shelf", x: -21, z: -1, rotY: 0, w: 2.6, d: 0.85, h: 2.2 },
  { id: "p_shelf3", kind: "shelf", x: -21, z: 2.8, rotY: 0, w: 2.6, d: 0.85, h: 2.2 },
  { id: "p_crate_s1", kind: "crate", x: -16.5, z: 3.4, rotY: 0.2, w: 1.2, d: 1.2, h: 1.1 },
  { id: "p_crate_s2", kind: "crate", x: -15.2, z: -5.8, rotY: 0, w: 1.1, d: 1.1, h: 0.95 },
  // Boiler Room (SW)
  { id: "p_boiler1", kind: "boiler", x: -20.5, z: 14.5, rotY: 0, w: 2.2, d: 2.2, h: 2.6 },
  { id: "p_boiler2", kind: "boiler", x: -20.5, z: 10.2, rotY: 0, w: 1.8, d: 1.8, h: 2.4 },
  { id: "p_locker_b", kind: "locker", x: -15.5, z: 18.8, rotY: 0, w: 1.8, d: 0.7, h: 2 },
  { id: "p_trash_b", kind: "trash_bin", x: -14.2, z: 8.5, rotY: 0, w: 0.5, d: 0.5, h: 0.7 },
  // Office A (NE)
  { id: "p_desk_o1", kind: "desk", x: 18.5, z: -15.5, rotY: 0, w: 2, d: 0.95, h: 0.82 },
  { id: "p_chair_o1", kind: "chair", x: 18.5, z: -16.6, rotY: 0, w: 0.65, d: 0.65, h: 1 },
  { id: "p_desk_o2", kind: "desk", x: 18.5, z: -10.5, rotY: 0, w: 2, d: 0.95, h: 0.82 },
  { id: "p_chair_o2", kind: "chair", x: 18.5, z: -9.4, rotY: Math.PI, w: 0.65, d: 0.65, h: 1 },
  { id: "p_cab_o1", kind: "cabinet", x: 22.8, z: -17.5, rotY: -Math.PI / 2, w: 0.8, d: 1.6, h: 1.5 },
  { id: "p_cab_o2", kind: "cabinet", x: 22.8, z: -14.8, rotY: -Math.PI / 2, w: 0.8, d: 1.6, h: 1.5 },
  { id: "p_plant_o", kind: "plant", x: 22.6, z: -8, rotY: 0, w: 0.8, d: 0.8, h: 1.5 },
  // Library (E center)
  { id: "p_bs1", kind: "bookshelf", x: 22.6, z: -3.2, rotY: -Math.PI / 2, w: 0.7, d: 2.4, h: 2.3 },
  { id: "p_bs2", kind: "bookshelf", x: 22.6, z: 0.8, rotY: -Math.PI / 2, w: 0.7, d: 2.4, h: 2.3 },
  { id: "p_bs3", kind: "bookshelf", x: 22.6, z: 4.8, rotY: -Math.PI / 2, w: 0.7, d: 2.4, h: 2.3 },
  { id: "p_table_l", kind: "dining_table", x: 17.5, z: 1, rotY: 0, w: 1.8, d: 2.8, h: 0.82 },
  // Security Room (SE)
  { id: "p_sec_desk", kind: "desk", x: 19.2, z: 17.5, rotY: 0, w: 3.4, d: 1, h: 0.86 },
  { id: "p_sec_chair", kind: "chair", x: 19.2, z: 16.3, rotY: 0, w: 0.65, d: 0.65, h: 1 },
  { id: "p_locker_s", kind: "locker", x: 22.8, z: 11.8, rotY: -Math.PI / 2, w: 0.7, d: 2, h: 2 },
  { id: "p_srv_s", kind: "server_rack", x: 15.2, z: 18.2, rotY: 0, w: 1.2, d: 0.9, h: 2.1 },
  // Kitchen (N center)
  { id: "p_cnt1", kind: "counter", x: -4.8, z: -18.8, rotY: 0, w: 3.8, d: 0.95, h: 0.95 },
  { id: "p_cnt2", kind: "counter", x: 2.2, z: -18.8, rotY: 0, w: 3.4, d: 0.95, h: 0.95 },
  { id: "p_fridge", kind: "fridge", x: 6.4, z: -18.6, rotY: 0, w: 1.1, d: 1, h: 2.15 },
  { id: "p_vend", kind: "vending", x: -6.8, z: -15, rotY: Math.PI / 2, w: 0.9, d: 1.2, h: 2 },
  { id: "p_dt", kind: "dining_table", x: 0, z: -14.2, rotY: 0, w: 2.6, d: 1.3, h: 0.82 },
  { id: "p_trash_k", kind: "trash_bin", x: 5.5, z: -12, rotY: 0, w: 0.55, d: 0.55, h: 0.75 },
  // Conference Room (S center)
  { id: "p_conf", kind: "conference_table", x: 0, z: 15.2, rotY: 0, w: 4.8, d: 1.9, h: 0.82 },
  { id: "p_chair_c1", kind: "chair", x: -1.6, z: 13.7, rotY: 0, w: 0.65, d: 0.65, h: 0.98 },
  { id: "p_chair_c2", kind: "chair", x: 0, z: 13.7, rotY: 0, w: 0.65, d: 0.65, h: 0.98 },
  { id: "p_chair_c3", kind: "chair", x: 1.6, z: 13.7, rotY: 0, w: 0.65, d: 0.65, h: 0.98 },
  { id: "p_chair_c4", kind: "chair", x: -1.6, z: 16.7, rotY: Math.PI, w: 0.65, d: 0.65, h: 0.98 },
  { id: "p_chair_c5", kind: "chair", x: 1.6, z: 16.7, rotY: Math.PI, w: 0.65, d: 0.65, h: 0.98 },
  { id: "p_plant_c", kind: "plant", x: -6.4, z: 18.2, rotY: 0, w: 0.8, d: 0.8, h: 1.5 },
  { id: "p_sink_u", kind: "sink", x: 6.4, z: 18.8, rotY: 0, w: 1.4, d: 0.75, h: 0.92 }
];
var PAINTINGS = [
  { x: 0, y: 1.85, z: -19.72, rotY: 0, seed: 1 },
  { x: -11.72, y: 1.85, z: -4.5, rotY: Math.PI / 2, seed: 2 },
  { x: 11.72, y: 1.85, z: 4.5, rotY: -Math.PI / 2, seed: 3 },
  { x: 0, y: 1.85, z: 19.72, rotY: Math.PI, seed: 4 },
  { x: 7.72, y: 1.85, z: -2.2, rotY: -Math.PI / 2, seed: 5 },
  { x: -7.72, y: 1.85, z: -2.8, rotY: Math.PI / 2, seed: 6 }
];
var TASK_SPOTS = [
  { id: "t_boxes", roomId: "storage", roomName: "Depo", label: "Kutular\u0131 Raflara Diz", kind: "boxes", x: -18.5, z: -2.8 },
  { id: "t_wires", roomId: "electrical", roomName: "\u015Eartel Odas\u0131", label: "Kablolar\u0131 Ba\u011Fla", kind: "wires", x: -18.5, z: -17.2 },
  { id: "t_pressure", roomId: "boiler", roomName: "Kazan Dairesi", label: "Bas\u0131n\xE7 Vanas\u0131n\u0131 Dengele", kind: "pressure", x: -18.2, z: 14.5 },
  { id: "t_trash", roomId: "kitchen", roomName: "Mutfak", label: "\xC7\xF6pleri Topla", kind: "trash", x: 5.5, z: -12.8 },
  { id: "t_spill", roomId: "kitchen", roomName: "Mutfak", label: "Su S\u0131z\u0131nt\u0131s\u0131n\u0131 Temizle", kind: "spill", x: -3.2, z: -16.8 },
  { id: "t_files", roomId: "office", roomName: "Ofis A", label: "Dosyalar\u0131 S\u0131rala", kind: "files", x: 18.5, z: -14 },
  { id: "t_books", roomId: "library", roomName: "K\xFCt\xFCphane", label: "Kitaplar\u0131 Yerle\u015Ftir", kind: "books", x: 21, z: 0.8 },
  { id: "t_console", roomId: "security", roomName: "G\xFCvenlik", label: "Kamera Panelini S\u0131f\u0131rla", kind: "console", x: 19.2, z: 16 },
  { id: "t_painting", roomId: "conference", roomName: "Toplant\u0131", label: "Tabloyu ve Masay\u0131 D\xFCzelt", kind: "painting", x: 0, z: 18.2 },
  { id: "t_breaker_check", roomId: "atrium", roomName: "Ana Salon", label: "Resepsiyon Kayd\u0131n\u0131 \u0130\u015Fle", kind: "breaker_check", x: 3.6, z: -2 }
];
var SPAWN_POINTS = [
  { x: -3.8, z: -2.2, yaw: 0.4 },
  { x: 0.5, z: -0.5, yaw: -0.5 },
  { x: -0.8, z: 1.5, yaw: 0.1 },
  { x: 4.5, z: 0.5, yaw: -1.4 },
  { x: 0.8, z: 4, yaw: 2.8 },
  { x: -5.2, z: 0.2, yaw: 1.2 },
  { x: 2.5, z: -4.2, yaw: 0.8 },
  { x: -9.8, z: -4, yaw: 0 },
  { x: 9.8, z: -4, yaw: 0 },
  { x: -9.8, z: 4, yaw: Math.PI },
  { x: 9.8, z: 4, yaw: Math.PI },
  { x: 0, z: -8, yaw: 0 }
];

// server.ts
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var IS_PROD = process.env.NODE_ENV === "production";
var DEFAULT_SETTINGS = {
  maxPlayers: 10,
  killerCount: 1,
  doorLockSeconds: 10,
  taskTarget: 8,
  voiceEcho: true,
  moveSpeed: 4.6,
  sprintSpeed: 6.9
};
var rooms = /* @__PURE__ */ new Map();
var clientToRoom = /* @__PURE__ */ new Map();
var clientSockets = /* @__PURE__ */ new Map();
function safeSend(ws, msg) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}
function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}
function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function pickUniqueCharacter(room) {
  const used = new Set(Array.from(room.players.values()).map((p) => p.characterId));
  const available = CHARACTER_CATALOG.map((c) => c.id).filter((id) => !used.has(id));
  if (available.length > 0) {
    return available[Math.floor(Math.random() * available.length)];
  }
  return Math.floor(Math.random() * CHARACTER_CATALOG.length);
}
function createInitialDoors() {
  const map = /* @__PURE__ */ new Map();
  for (const d of DOORS) {
    map.set(d.id, { id: d.id, isOpen: false, lockedUntil: 0 });
  }
  return map;
}
function createInitialTasks(targetCount) {
  const map = /* @__PURE__ */ new Map();
  const picked = shuffle(TASK_SPOTS).slice(0, Math.min(targetCount, TASK_SPOTS.length));
  for (const t of picked) {
    map.set(t.id, {
      id: t.id,
      roomId: t.roomId,
      roomName: t.roomName,
      label: t.label,
      kind: t.kind,
      completed: false
    });
  }
  return map;
}
function buildPublicPlayer(p) {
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
    speedBoostUntil: p.speedBoostUntil
  };
}
function buildSnapshot(room) {
  const tasks = Array.from(room.tasks.values());
  const tasksCompleted = tasks.filter((t) => t.completed).length;
  const now = Date.now();
  room.announcements = room.announcements.filter((a) => now < a.createdAt + a.durationMs + 2e3);
  const activeDistraction = room.activeDistraction && room.activeDistraction.endsAt > now ? room.activeDistraction : null;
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
    maxWrongArrests: room.maxWrongArrests
  };
}
function broadcastRoomState(room) {
  const snapshot = buildSnapshot(room);
  const payload = { type: "room:state", room: snapshot };
  for (const p of room.players.values()) {
    safeSend(p.ws, payload);
  }
}
function broadcastToRoom(room, msg, excludeId) {
  for (const p of room.players.values()) {
    if (p.id !== excludeId) safeSend(p.ws, msg);
  }
}
function pushAnnouncement(room, text, tone, durationMs = 5e3) {
  const announcement = {
    id: crypto.randomUUID(),
    text,
    tone,
    createdAt: Date.now(),
    durationMs
  };
  room.announcements.push(announcement);
  if (room.announcements.length > 6) {
    room.announcements = room.announcements.slice(-6);
  }
  broadcastToRoom(room, { type: "announcement", announcement });
}
function getRoomSummaries() {
  const list = [];
  for (const room of rooms.values()) {
    const host = room.players.get(room.hostId);
    list.push({
      code: room.code,
      name: room.name,
      hostName: host?.name ?? "Kurucu",
      playerCount: room.players.size,
      maxPlayers: room.settings.maxPlayers,
      killerCount: room.settings.killerCount,
      phase: room.phase
    });
  }
  return list.sort((a, b) => b.playerCount - a.playerCount);
}
function broadcastRoomList() {
  const msg = { type: "rooms:updated", rooms: getRoomSummaries() };
  for (const [id, ws] of clientSockets.entries()) {
    if (!clientToRoom.has(id)) {
      safeSend(ws, msg);
    }
  }
}
function dist2D(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}
function finishGame(room, winner, reason) {
  room.phase = "ended";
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
      arrested: p.arrested
    }))
  };
  pushAnnouncement(
    room,
    winner === "humans" ? `\u0130nsanlar Kazand\u0131 \u2014 ${reason}` : `Katiller Kazand\u0131 \u2014 ${reason}`,
    winner === "humans" ? "success" : "danger",
    8e3
  );
  broadcastRoomState(room);
  broadcastRoomList();
}
function checkWinConditions(room) {
  if (room.phase !== "playing") return;
  const players = Array.from(room.players.values());
  const freeKillers = players.filter((p) => p.role === "killer" && p.alive && !p.arrested);
  if (freeKillers.length === 0) {
    finishGame(room, "humans", "T\xFCm katiller etkisiz hale getirildi!");
    return;
  }
  const policeAlive = players.some((p) => p.role === "police" && p.alive);
  if (players.some((p) => p.role === "police") && !policeAlive) {
    finishGame(room, "humans", "Katil polisi \xF6ld\xFCrd\xFC! \u0130nsanlar kazand\u0131.");
    return;
  }
  const aliveInnocents = players.filter(
    (p) => p.role !== "killer" && p.role !== "police" && p.alive && !p.arrested
  );
  const allNonKillerAlive = players.filter((p) => p.role !== "killer" && p.alive && !p.arrested);
  if (aliveInnocents.length === 0 && players.length >= 3) {
    finishGame(room, "killers", "T\xFCm i\u015F\xE7iler ve usta ortadan kald\u0131r\u0131ld\u0131!");
    return;
  }
  if (allNonKillerAlive.length === 0) {
    finishGame(room, "killers", "Evde hayatta kalan kimse kalmad\u0131!");
    return;
  }
  const tasks = Array.from(room.tasks.values());
  if (tasks.length > 0 && tasks.every((t) => t.completed)) {
    finishGame(room, "humans", "T\xFCm ev g\xF6revleri tamamland\u0131!");
  }
}
function assignRolesAndStart(room) {
  const players = shuffle(Array.from(room.players.values()));
  if (players.length < 2) {
    const host = room.players.get(room.hostId);
    if (host) {
      safeSend(host.ws, {
        type: "error",
        message: "Oyunu ba\u015Flatmak i\xE7in en az 2 ger\xE7ek oyuncu gerekli. Tek ba\u015F\u0131na gezmek i\xE7in Deneme Modunu kullan\u0131n."
      });
    }
    return;
  }
  const desiredKillers = room.settings.killerCount === 2 && players.length >= 4 ? 2 : 1;
  const charDeck = shuffle(CHARACTER_CATALOG.map((c) => c.id));
  const spawns = shuffle(SPAWN_POINTS);
  players.forEach((p, idx) => {
    p.characterId = charDeck[idx % charDeck.length];
    p.alive = true;
    p.arrested = false;
    p.ready = true;
    p.killCooldownUntil = Date.now() + 8e3;
    p.arrestCooldownUntil = Date.now() + 5e3;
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
      p.role = "killer";
    } else if (idx === desiredKillers) {
      p.role = "police";
    } else if (idx === desiredKillers + 1 && players.length >= 3) {
      p.role = "usta";
    } else {
      p.role = "worker";
    }
  });
  room.phase = "playing";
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
  for (const p of players) {
    safeSend(p.ws, { type: "role:assigned", role: p.role });
  }
  pushAnnouncement(
    room,
    "Oyun ba\u015Flad\u0131! Rol\xFCn\xFC kimseye belli etme, sesini k\u0131s\u0131k tut.",
    "info",
    4500
  );
  broadcastRoomState(room);
  broadcastRoomList();
}
function leaveCurrentRoom(clientId) {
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
  if (leaving && room.phase === "playing") {
    pushAnnouncement(room, `${leaving.name} odadan ayr\u0131ld\u0131.`, "warning", 3500);
    checkWinConditions(room);
  }
  broadcastRoomState(room);
  broadcastRoomList();
}
function sanitizeName(raw) {
  const cleaned = String(raw ?? "").replace(/[<>]/g, "").trim().slice(0, 20);
  return cleaned || "Oyuncu";
}
function clampSettings(input, current) {
  const base = current ?? DEFAULT_SETTINGS;
  return {
    maxPlayers: Math.max(4, Math.min(12, Number(input?.maxPlayers ?? base.maxPlayers) || 10)),
    killerCount: input?.killerCount === 2 ? 2 : input?.killerCount === 1 ? 1 : base.killerCount,
    doorLockSeconds: Math.max(5, Math.min(20, Number(input?.doorLockSeconds ?? base.doorLockSeconds) || 10)),
    taskTarget: Math.max(4, Math.min(TASK_SPOTS.length, Number(input?.taskTarget ?? base.taskTarget) || 8)),
    voiceEcho: typeof input?.voiceEcho === "boolean" ? input.voiceEcho : base.voiceEcho,
    moveSpeed: Math.max(3.6, Math.min(6, Number(input?.moveSpeed ?? base.moveSpeed) || 4.6)),
    sprintSpeed: Math.max(5.5, Math.min(8.5, Number(input?.sprintSpeed ?? base.sprintSpeed) || 6.9))
  };
}
function handleMessage(clientId, ws, raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  switch (msg.type) {
    case "ping": {
      safeSend(ws, { type: "pong", t: msg.t });
      return;
    }
    case "rooms:list": {
      safeSend(ws, { type: "rooms:updated", rooms: getRoomSummaries() });
      return;
    }
    case "room:create": {
      leaveCurrentRoom(clientId);
      const code = generateRoomCode();
      const settings = clampSettings(msg.settings);
      const spawn = SPAWN_POINTS[0];
      const room = {
        code,
        name: sanitizeName(msg.roomName || "Sar\u0131 Ev Odas\u0131"),
        hostId: clientId,
        phase: "lobby",
        settings,
        players: /* @__PURE__ */ new Map(),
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
        maxWrongArrests: 2
      };
      const player = {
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
        role: "worker",
        killCooldownUntil: 0,
        arrestCooldownUntil: 0
      };
      room.players.set(clientId, player);
      rooms.set(code, room);
      clientToRoom.set(clientId, code);
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }
    case "room:join": {
      const code = String(msg.code || "").trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        safeSend(ws, { type: "error", message: "Bu oda kodu bulunamad\u0131." });
        return;
      }
      if (room.players.size >= room.settings.maxPlayers) {
        safeSend(ws, { type: "error", message: "Oda dolu." });
        return;
      }
      if (room.phase === "playing") {
        safeSend(ws, { type: "error", message: "Oyun \u015Fu anda devam ediyor. Bitince kat\u0131labilirsiniz." });
        return;
      }
      leaveCurrentRoom(clientId);
      const spawn = SPAWN_POINTS[room.players.size % SPAWN_POINTS.length];
      const player = {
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
        role: "worker",
        killCooldownUntil: 0,
        arrestCooldownUntil: 0
      };
      room.players.set(clientId, player);
      clientToRoom.set(clientId, code);
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }
    case "room:leave": {
      leaveCurrentRoom(clientId);
      safeSend(ws, { type: "room:left" });
      safeSend(ws, { type: "rooms:updated", rooms: getRoomSummaries() });
      return;
    }
    case "room:ready": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const player = room?.players.get(clientId);
      if (!room || !player || room.phase !== "lobby") return;
      player.ready = Boolean(msg.ready);
      broadcastRoomState(room);
      return;
    }
    case "room:settings": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      if (!room || room.hostId !== clientId || room.phase !== "lobby") return;
      room.settings = clampSettings(msg.settings, room.settings);
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }
    case "game:start": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      if (!room || room.hostId !== clientId || room.phase === "playing") return;
      assignRolesAndStart(room);
      return;
    }
    case "game:return_lobby": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      if (!room || room.hostId !== clientId) return;
      room.phase = "lobby";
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
    case "player:move": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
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
          type: "player:moved",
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
            speedBoostUntil: player.speedBoostUntil
          }
        },
        clientId
      );
      return;
    }
    case "player:mic": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const player = room?.players.get(clientId);
      if (!room || !player) return;
      player.micMuted = Boolean(msg.muted);
      player.speaking = !player.micMuted && Boolean(msg.speaking);
      broadcastToRoom(
        room,
        { type: "player:mic", id: player.id, muted: player.micMuted, speaking: player.speaking },
        clientId
      );
      return;
    }
    case "door:toggle": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const player = room?.players.get(clientId);
      const doorDef = DOORS.find((d) => d.id === msg.doorId);
      const door = room?.doors.get(msg.doorId);
      if (!room || !player || !doorDef || !door || !player.alive) return;
      if (dist2D(player.x, player.z, doorDef.x, doorDef.z) > 3.2) return;
      if (Date.now() < door.lockedUntil) {
        const secs = Math.ceil((door.lockedUntil - Date.now()) / 1e3);
        safeSend(ws, {
          type: "action:feedback",
          ok: false,
          message: `Kap\u0131 kilitli! (${secs} sn)`
        });
        return;
      }
      door.isOpen = !door.isOpen;
      broadcastToRoom(room, { type: "door:updated", door: { ...door } });
      return;
    }
    case "task:complete": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const player = room?.players.get(clientId);
      const taskDef = TASK_SPOTS.find((t) => t.id === msg.taskId);
      const task = room?.tasks.get(msg.taskId);
      if (!room || !player || !taskDef || !task || room.phase !== "playing") return;
      if (!player.alive || player.arrested || player.role === "killer") return;
      if (task.completed) return;
      if (dist2D(player.x, player.z, taskDef.x, taskDef.z) > 3.6) return;
      task.completed = true;
      task.completedBy = player.name;
      safeSend(ws, { type: "action:feedback", ok: true, message: `G\xF6rev tamamland\u0131: ${task.label}` });
      broadcastRoomState(room);
      checkWinConditions(room);
      return;
    }
    case "breaker:fix": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const player = room?.players.get(clientId);
      if (!room || !player || room.phase !== "playing" || !player.alive || player.arrested) return;
      if (room.lightsOn) {
        safeSend(ws, { type: "action:feedback", ok: false, message: "\u015Eartel zaten a\xE7\u0131k." });
        return;
      }
      if (player.role !== "usta") {
        safeSend(ws, {
          type: "action:feedback",
          ok: false,
          message: "\u015Earteli sadece Usta a\xE7abilir!"
        });
        return;
      }
      if (dist2D(player.x, player.z, BREAKER_POS.x, BREAKER_POS.z) > 3.4) {
        safeSend(ws, { type: "action:feedback", ok: false, message: "\u015Eartele daha fazla yakla\u015F." });
        return;
      }
      room.lightsOn = true;
      room.breakerSabotageAt = 0;
      pushAnnouncement(room, "Usta \u015Farteli a\xE7t\u0131! I\u015F\u0131klar geri geldi.", "success", 4500);
      broadcastRoomState(room);
      return;
    }
    case "killer:kill": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const killer = room?.players.get(clientId);
      const target = room?.players.get(msg.targetId);
      if (!room || !killer || !target || room.phase !== "playing") return;
      if (killer.role !== "killer" || !killer.alive || killer.arrested) return;
      if (!target.alive || target.arrested || target.role === "killer") return;
      if (Date.now() < killer.killCooldownUntil) {
        safeSend(ws, {
          type: "action:feedback",
          ok: false,
          message: `Bekleme s\xFCresi: ${Math.ceil((killer.killCooldownUntil - Date.now()) / 1e3)} sn`
        });
        return;
      }
      if (dist2D(killer.x, killer.z, target.x, target.z) > 3.2) {
        safeSend(ws, { type: "action:feedback", ok: false, message: "Hedef \xE7ok uzakta." });
        return;
      }
      killer.killCooldownUntil = Date.now() + 14e3;
      target.alive = false;
      if (target.role === "police") {
        finishGame(room, "humans", `Katil polisi (${target.name}) \xF6ld\xFCrd\xFC!`);
        return;
      }
      safeSend(ws, {
        type: "action:feedback",
        ok: true,
        message: `${target.name} etkisiz hale getirildi.`,
        cooldownMs: 14e3
      });
      pushAnnouncement(room, "Evde biri sessizce yere y\u0131\u011F\u0131ld\u0131...", "danger", 4500);
      broadcastRoomState(room);
      checkWinConditions(room);
      return;
    }
    case "killer:sabotage": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const killer = room?.players.get(clientId);
      if (!room || !killer || room.phase !== "playing") return;
      if (killer.role !== "killer" || !killer.alive || killer.arrested) return;
      const now = Date.now();
      const action = msg.action;
      if (action === "lights_off") {
        if (!room.lightsOn) {
          safeSend(ws, { type: "action:feedback", ok: false, message: "I\u015F\u0131klar zaten kapal\u0131." });
          return;
        }
        if (now < room.sabotageCooldownUntil) {
          safeSend(ws, { type: "action:feedback", ok: false, message: "\u015Eartel sabotaj\u0131 haz\u0131rlan\u0131yor." });
          return;
        }
        room.lightsOn = false;
        room.breakerSabotageAt = now;
        room.sabotageCooldownUntil = now + 4e4;
        pushAnnouncement(
          room,
          "\u015Eartel indirildi! I\u015F\u0131klar\u0131 sadece Usta a\xE7abilir.",
          "danger",
          5500
        );
        broadcastRoomState(room);
        return;
      }
      if (action === "lock_doors") {
        if (now < room.lockCooldownUntil) {
          safeSend(ws, { type: "action:feedback", ok: false, message: "Kap\u0131 kilidi haz\u0131rlan\u0131yor." });
          return;
        }
        const lockMs = room.settings.doorLockSeconds * 1e3;
        const until = now + lockMs;
        for (const door of room.doors.values()) {
          door.isOpen = false;
          door.lockedUntil = until;
        }
        room.lockCooldownUntil = now + 3e4;
        pushAnnouncement(
          room,
          `T\xFCm oda kap\u0131lar\u0131 ${room.settings.doorLockSeconds} saniyeli\u011Fine kilitlendi!`,
          "warning",
          5e3
        );
        broadcastRoomState(room);
        return;
      }
      if (action === "distraction") {
        if (now < room.distractionCooldownUntil) {
          safeSend(ws, { type: "action:feedback", ok: false, message: "Alarm haz\u0131rlan\u0131yor." });
          return;
        }
        const rz = ROOM_ZONES[Math.floor(Math.random() * ROOM_ZONES.length)];
        room.activeDistraction = {
          id: crypto.randomUUID(),
          roomId: rz.id,
          x: (rz.minX + rz.maxX) / 2,
          z: (rz.minZ + rz.maxZ) / 2,
          endsAt: now + 8e3
        };
        room.distractionCooldownUntil = now + 26e3;
        pushAnnouncement(room, `${rz.name} taraf\u0131ndan garip bir alarm sesi geliyor!`, "warning", 4500);
        broadcastRoomState(room);
        return;
      }
      if (action === "shadow_step") {
        if (now < room.boostCooldownUntil) {
          safeSend(ws, { type: "action:feedback", ok: false, message: "H\u0131z hamlesi haz\u0131rlan\u0131yor." });
          return;
        }
        killer.speedBoostUntil = now + 6e3;
        room.boostCooldownUntil = now + 24e3;
        safeSend(ws, { type: "action:feedback", ok: true, message: "6 saniye h\u0131zl\u0131 ve sessiz ad\u0131m!" });
        broadcastRoomState(room);
        return;
      }
      return;
    }
    case "police:arrest": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const police = room?.players.get(clientId);
      const target = room?.players.get(msg.targetId);
      if (!room || !police || !target || room.phase !== "playing") return;
      if (police.role !== "police" || !police.alive || police.arrested) return;
      if (!target.alive || target.arrested || target.id === police.id) return;
      if (Date.now() < police.arrestCooldownUntil) {
        safeSend(ws, {
          type: "action:feedback",
          ok: false,
          message: `Bekleme s\xFCresi: ${Math.ceil((police.arrestCooldownUntil - Date.now()) / 1e3)} sn`
        });
        return;
      }
      if (dist2D(police.x, police.z, target.x, target.z) > 3.5) {
        safeSend(ws, { type: "action:feedback", ok: false, message: "\u015E\xFCpheliye daha fazla yakla\u015F." });
        return;
      }
      police.arrestCooldownUntil = Date.now() + 9e3;
      if (target.role === "killer") {
        target.arrested = true;
        target.alive = false;
        const remainingKillers = Array.from(room.players.values()).filter(
          (p) => p.role === "killer" && p.alive && !p.arrested
        ).length;
        if (remainingKillers === 0) {
          finishGame(room, "humans", `Polis ${target.name} adl\u0131 katili tutuklad\u0131!`);
          return;
        }
        pushAnnouncement(
          room,
          `Polis ${target.name} adl\u0131 ki\u015Fiyi tutuklad\u0131 \u2014 KAT\u0130L \xC7IKTI! Kalan: ${remainingKillers}`,
          "success",
          6e3
        );
        broadcastRoomState(room);
        return;
      }
      room.wrongArrests += 1;
      pushAnnouncement(
        room,
        `Polis ${target.name} adl\u0131 ki\u015Fiyi tutuklad\u0131 ama katil de\u011Filmi\u015F!`,
        "warning",
        6e3
      );
      if (room.wrongArrests >= room.maxWrongArrests) {
        finishGame(
          room,
          "killers",
          `Polis masum birini (${target.name}) tutuklayarak hata yapt\u0131!`
        );
        return;
      }
      broadcastRoomState(room);
      return;
    }
    case "rtc:signal": {
      const room = rooms.get(clientToRoom.get(clientId) || "");
      const target = room?.players.get(msg.targetId);
      if (!room || !target) return;
      safeSend(target.ws, { type: "rtc:signal", fromId: clientId, payload: msg.payload });
      return;
    }
  }
}
async function startServer() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      rooms: rooms.size,
      players: clientSockets.size,
      uptime: Math.floor(process.uptime())
    });
  });
  app.get("/api/rooms", (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    const clientId = crypto.randomUUID();
    clientSockets.set(clientId, ws);
    safeSend(ws, { type: "welcome", clientId });
    safeSend(ws, { type: "rooms:updated", rooms: getRoomSummaries() });
    ws.on("message", (data) => {
      handleMessage(clientId, ws, data.toString());
    });
    ws.on("close", () => {
      leaveCurrentRoom(clientId);
      clientSockets.delete(clientId);
    });
    ws.on("error", () => {
      leaveCurrentRoom(clientId);
      clientSockets.delete(clientId);
    });
  });
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, IS_PROD && fs.existsSync(path.resolve(__dirname, "../dist")) ? "../dist" : "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Sari Koridor server listening on http://0.0.0.0:${PORT} (ws://0.0.0.0:${PORT}/ws)`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
