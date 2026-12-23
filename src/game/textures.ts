import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface TexturePack {
  wallpaperYellow: THREE.CanvasTexture;
  wallConcrete: THREE.CanvasTexture;
  wallTile: THREE.CanvasTexture;
  wallDarkWood: THREE.CanvasTexture;
  floorCarpet: THREE.CanvasTexture;
  floorTile: THREE.CanvasTexture;
  floorConcrete: THREE.CanvasTexture;
  floorWood: THREE.CanvasTexture;
  ceilingGrid: THREE.CanvasTexture;
  doorWood: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy = 4): TexturePack {
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Classic damp yellow Backrooms wallpaper with subtle vertical stripe & baseboard
  const [wpCanvas, wp] = createCanvas(512, 512);
  const wpGrad = wp.createLinearGradient(0, 0, 0, 512);
  wpGrad.addColorStop(0, '#c2ad65');
  wpGrad.addColorStop(0.55, '#c8b46d');
  wpGrad.addColorStop(0.86, '#a99450');
  wpGrad.addColorStop(1, '#8f7b3e');
  wp.fillStyle = wpGrad;
  wp.fillRect(0, 0, 512, 512);
  // Subtle alternating vertical stripes
  for (let x = 0; x < 512; x += 32) {
    wp.fillStyle = x % 64 === 0 ? 'rgba(90,74,30,0.09)' : 'rgba(255,244,195,0.06)';
    wp.fillRect(x, 0, 16, 470);
    // Faint retro chevron/diamond motif
    wp.strokeStyle = 'rgba(105,86,34,0.12)';
    wp.lineWidth = 1.5;
    for (let y = 24; y < 450; y += 64) {
      wp.beginPath();
      wp.moveTo(x + 8, y);
      wp.lineTo(x + 16, y + 12);
      wp.lineTo(x + 8, y + 24);
      wp.lineTo(x, y + 12);
      wp.closePath();
      wp.stroke();
    }
  }
  // Damp moisture patches near floor
  for (let i = 0; i < 24; i++) {
    const px = Math.random() * 512;
    const py = 360 + Math.random() * 140;
    const r = 18 + Math.random() * 42;
    const g = wp.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(72,58,28,0.22)');
    g.addColorStop(1, 'rgba(72,58,28,0)');
    wp.fillStyle = g;
    wp.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Dark wood baseboard
  wp.fillStyle = '#3b2c1d';
  wp.fillRect(0, 478, 512, 34);
  wp.fillStyle = '#523e28';
  wp.fillRect(0, 474, 512, 6);
  const wallpaperYellow = track(finalizeTexture(wpCanvas, 1, 1, true, maxAnisotropy));

  // 2. Concrete utility wall
  const [cwCanvas, cw] = createCanvas(512, 512);
  cw.fillStyle = '#6f6c63';
  cw.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const v = 90 + Math.floor(Math.random() * 45);
    cw.fillStyle = `rgba(${v},${v - 2},${v - 6},0.22)`;
    cw.fillRect(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 6, 3 + Math.random() * 6);
  }
  // Panel seam lines
  cw.strokeStyle = 'rgba(35,33,28,0.45)';
  cw.lineWidth = 3;
  cw.strokeRect(2, 2, 252, 508);
  cw.strokeRect(258, 2, 252, 508);
  // Subtle hazard band lower edge
  cw.fillStyle = '#403b31';
  cw.fillRect(0, 480, 512, 32);
  const wallConcrete = track(finalizeTexture(cwCanvas, 1, 1, true, maxAnisotropy));

  // 3. Kitchen / Utility tile wall
  const [twCanvas, tw] = createCanvas(512, 512);
  tw.fillStyle = '#b9b4a3';
  tw.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const shade = 175 + Math.floor((Math.random() - 0.5) * 20);
      tw.fillStyle = `rgb(${shade},${shade - 4},${shade - 18})`;
      tw.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  tw.fillStyle = '#332d26';
  tw.fillRect(0, 482, 512, 30);
  const wallTile = track(finalizeTexture(twCanvas, 1, 1, true, maxAnisotropy));

  // 4. Dark wood wainscoting wall (Library / Conference)
  const [dwCanvas, dw] = createCanvas(512, 512);
  dw.fillStyle = '#99824f';
  dw.fillRect(0, 0, 512, 290);
  for (let x = 0; x < 512; x += 32) {
    dw.fillStyle = x % 64 === 0 ? 'rgba(60,42,18,0.1)' : 'rgba(255,240,190,0.06)';
    dw.fillRect(x, 0, 16, 290);
  }
  dw.fillStyle = '#462f1d';
  dw.fillRect(0, 290, 512, 222);
  dw.fillStyle = '#5c3f26';
  dw.fillRect(0, 286, 512, 10);
  for (let x = 16; x < 512; x += 128) {
    dw.strokeStyle = '#2d1c10';
    dw.lineWidth = 6;
    dw.strokeRect(x, 316, 96, 150);
    dw.strokeStyle = '#6c4b30';
    dw.lineWidth = 2;
    dw.strokeRect(x + 6, 322, 84, 138);
  }
  const wallDarkWood = track(finalizeTexture(dwCanvas, 1, 1, true, maxAnisotropy));

  // 5. Damp beige Backrooms carpet
  const [cpCanvas, cp] = createCanvas(512, 512);
  cp.fillStyle = '#9a8b5f';
  cp.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const dark = Math.random() > 0.5;
    cp.fillStyle = dark ? 'rgba(68,58,34,0.22)' : 'rgba(195,182,135,0.2)';
    cp.fillRect(x, y, 2, 3);
  }
  for (let i = 0; i < 10; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const r = 30 + Math.random() * 55;
    const g = cp.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(62,52,28,0.18)');
    g.addColorStop(1, 'rgba(62,52,28,0)');
    cp.fillStyle = g;
    cp.fillRect(px - r, py - r, r * 2, r * 2);
  }
  const floorCarpet = track(finalizeTexture(cpCanvas, 10, 10, true, maxAnisotropy));

  // 6. Checker floor tile (Kitchen / Security)
  const [ftCanvas, ft] = createCanvas(512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const alt = ((x + y) / 64) % 2 === 0;
      ft.fillStyle = alt ? '#aba38c' : '#5f5b4e';
      ft.fillRect(x, y, 64, 64);
      ft.strokeStyle = 'rgba(30,28,22,0.35)';
      ft.lineWidth = 2;
      ft.strokeRect(x, y, 64, 64);
    }
  }
  const floorTile = track(finalizeTexture(ftCanvas, 4, 4, true, maxAnisotropy));

  // 7. Concrete floor (Storage / Boiler / Electrical)
  const [fcCanvas, fc] = createCanvas(512, 512);
  fc.fillStyle = '#5c5a53';
  fc.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const v = 70 + Math.floor(Math.random() * 48);
    fc.fillStyle = `rgba(${v},${v - 2},${v - 5},0.22)`;
    fc.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
  }
  fc.strokeStyle = 'rgba(30,28,25,0.35)';
  fc.lineWidth = 4;
  fc.strokeRect(0, 0, 256, 256);
  fc.strokeRect(256, 256, 256, 256);
  const floorConcrete = track(finalizeTexture(fcCanvas, 3, 3, true, maxAnisotropy));

  // 8. Wood plank floor (Library)
  const [fwCanvas, fw] = createCanvas(512, 512);
  fw.fillStyle = '#5c3f27';
  fw.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const shade = Math.floor((Math.random() - 0.5) * 20);
    fw.fillStyle = `rgb(${94 + shade},${65 + shade},${40 + shade})`;
    fw.fillRect(0, y, 512, 30);
    fw.fillStyle = 'rgba(30,18,8,0.45)';
    fw.fillRect(0, y + 30, 512, 2);
  }
  const floorWood = track(finalizeTexture(fwCanvas, 4, 4, true, maxAnisotropy));

  // 9. Drop ceiling acoustic tile grid
  const [clCanvas, cl] = createCanvas(512, 512);
  cl.fillStyle = '#bdb593';
  cl.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 128) {
      const s = 180 + Math.floor((Math.random() - 0.5) * 14);
      cl.fillStyle = `rgb(${s},${s - 8},${s - 34})`;
      cl.fillRect(x + 4, y + 4, 120, 120);
      // Speckles
      for (let k = 0; k < 40; k++) {
        cl.fillStyle = 'rgba(80,72,48,0.25)';
        cl.fillRect(x + 6 + Math.random() * 116, y + 6 + Math.random() * 116, 2, 2);
      }
    }
  }
  cl.strokeStyle = '#736d57';
  cl.lineWidth = 6;
  for (let i = 0; i <= 512; i += 128) {
    cl.beginPath();
    cl.moveTo(i, 0);
    cl.lineTo(i, 512);
    cl.stroke();
    cl.beginPath();
    cl.moveTo(0, i);
    cl.lineTo(512, i);
    cl.stroke();
  }
  const ceilingGrid = track(finalizeTexture(clCanvas, 12, 10, true, maxAnisotropy));

  // 10. Oak paneled door
  const [drCanvas, dr] = createCanvas(256, 512);
  dr.fillStyle = '#5c3c22';
  dr.fillRect(0, 0, 256, 512);
  // Subtle wood grain
  for (let x = 0; x < 256; x += 3) {
    dr.fillStyle = Math.random() > 0.5 ? 'rgba(40,22,10,0.12)' : 'rgba(130,90,50,0.08)';
    dr.fillRect(x, 0, 2, 512);
  }
  // 4 recessed panels
  const drawPanel = (px: number, py: number, pw: number, ph: number) => {
    dr.fillStyle = '#472d19';
    dr.fillRect(px, py, pw, ph);
    dr.strokeStyle = '#7a5230';
    dr.lineWidth = 4;
    dr.strokeRect(px + 3, py + 3, pw - 6, ph - 6);
    dr.strokeStyle = '#2c1a0c';
    dr.lineWidth = 3;
    dr.strokeRect(px, py, pw, ph);
  };
  drawPanel(28, 34, 200, 196);
  drawPanel(28, 266, 200, 196);
  const doorWood = track(finalizeTexture(drCanvas, 1, 1, true, maxAnisotropy));

  return {
    wallpaperYellow,
    wallConcrete,
    wallTile,
    wallDarkWood,
    floorCarpet,
    floorTile,
    floorConcrete,
    floorWood,
    ceilingGrid,
    doorWood,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}

export function createPaintingTexture(seed: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 192);
  const palettes = [
    ['#1d242b', '#4d5d63', '#c8b375'],
    ['#2b1e1a', '#6e4c36', '#d8be89'],
    ['#1b2119', '#4a5c44', '#b9ad78'],
    ['#2a2621', '#73654e', '#e0d2a8'],
    ['#211d24', '#5e4c60', '#c7b08e'],
    ['#1c1b18', '#524938', '#bfa15a'],
  ];
  const [bg, mid, hi] = palettes[seed % palettes.length];
  const g = ctx.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, bg);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 192);

  // Abstract liminal horizon / corridor silhouette
  ctx.fillStyle = hi;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(96, 192);
  ctx.lineTo(118, 86);
  ctx.lineTo(138, 86);
  ctx.lineTo(160, 192);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#0e0d0a';
  ctx.fillRect(114, 72, 28, 36);
  ctx.fillStyle = hi;
  ctx.fillRect(122, 46, 12, 16);

  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, 256, 192);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNameTagTexture(name: string, speaking: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 56);
  ctx.clearRect(0, 0, 256, 56);
  ctx.fillStyle = speaking ? 'rgba(202, 138, 4, 0.92)' : 'rgba(17, 15, 10, 0.78)';
  ctx.strokeStyle = speaking ? '#fef08a' : 'rgba(235, 222, 180, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(14, 8, 228, 40, 10);
  ctx.fill();
  ctx.stroke();

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = speaking ? '#110f0a' : '#f3ecd8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoomSignTexture(label: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 64);
  ctx.fillStyle = '#201c14';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#c9a646';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.font = '700 24px "Chakra Petch", sans-serif';
  ctx.fillStyle = '#f0dfa6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), 128, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
