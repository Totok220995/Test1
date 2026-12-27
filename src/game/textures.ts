import * as THREE from 'three';
import type { LiveryConfig } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureColorTex(canvas: HTMLCanvasElement, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTex(canvas: HTMLCanvasElement, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  // Linear NoColorSpace for roughness / bump / normal data maps
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export interface RoadTextureSet {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

export function createRoadTextures(maxAniso: number): RoadTextureSet {
  const w = 1024;
  const h = 1024;
  const [ac, aCtx] = makeCanvas(w, h);
  const [rc, rCtx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  // Base dark asphalt
  aCtx.fillStyle = '#252930';
  aCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#c4c4c4'; // base matte-ish dry asphalt (~0.77)
  rCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Subtle shoulder concrete strips on outer 6%
  aCtx.fillStyle = '#333840';
  aCtx.fillRect(0, 0, w * 0.06, h);
  aCtx.fillRect(w * 0.94, 0, w * 0.06, h);

  // Mineral aggregate speckle noise
  const aImg = aCtx.getImageData(0, 0, w, h);
  const rImg = rCtx.getImageData(0, 0, w, h);
  const bImg = bCtx.getImageData(0, 0, w, h);
  const ad = aImg.data;
  const rd = rImg.data;
  const bd = bImg.data;

  // Deterministic pseudo-random for crisp repeatable asphalt
  let seed = 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < w * h; i++) {
    const n = (rand() - 0.5) * 28;
    const p = i * 4;
    ad[p] = Math.max(0, Math.min(255, ad[p] + n));
    ad[p + 1] = Math.max(0, Math.min(255, ad[p + 1] + n));
    ad[p + 2] = Math.max(0, Math.min(255, ad[p + 2] + n));
    const bv = Math.max(0, Math.min(255, 128 + n * 2.1));
    bd[p] = bv;
    bd[p + 1] = bv;
    bd[p + 2] = bv;
    const rv = Math.max(0, Math.min(255, rd[p] + (rand() - 0.5) * 35));
    rd[p] = rv;
    rd[p + 1] = rv;
    rd[p + 2] = rv;
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Darker tire-wear tracks (slightly glossier for specular sun streaks!)
  const tracks = [0.16, 0.25, 0.34, 0.42, 0.58, 0.66, 0.75, 0.84];
  for (const t of tracks) {
    const gx = aCtx.createLinearGradient(w * (t - 0.03), 0, w * (t + 0.03), 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)');
    gx.addColorStop(0.5, 'rgba(10,12,16,0.34)');
    gx.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = gx;
    aCtx.fillRect(w * (t - 0.035), 0, w * 0.07, h);

    const gr = rCtx.createLinearGradient(w * (t - 0.03), 0, w * (t + 0.03), 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.5, 'rgba(40,40,40,0.45)'); // smoother polished tire paths
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    rCtx.fillStyle = gr;
    rCtx.fillRect(w * (t - 0.035), 0, w * 0.07, h);
  }

  // Organic puddle patches in roughness map (shine realistically when wet)
  for (let i = 0; i < 16; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const rx = 45 + rand() * 85;
    const ry = 80 + rand() * 180;
    const pg = rCtx.createRadialGradient(px, py, 5, px, py, Math.max(rx, ry));
    pg.addColorStop(0, 'rgba(20,20,20,0.72)');
    pg.addColorStop(0.65, 'rgba(50,50,50,0.32)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    rCtx.translate(-px, -py);
    rCtx.fillStyle = pg;
    rCtx.fillRect(px - Math.max(rx, ry), py - Math.max(rx, ry), Math.max(rx, ry) * 2, Math.max(rx, ry) * 2);
    rCtx.restore();
  }

  // Subtle weathered tar seam cracks
  aCtx.strokeStyle = 'rgba(12,13,16,0.42)';
  aCtx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const sx = w * (0.1 + rand() * 0.8);
    aCtx.beginPath();
    aCtx.moveTo(sx, 0);
    aCtx.bezierCurveTo(sx + (rand() - 0.5) * 40, h * 0.33, sx + (rand() - 0.5) * 40, h * 0.66, sx, h);
    aCtx.stroke();
  }

  // Outer solid yellow toll-road edge lines (Indonesian Tol Trans-Jawa style)
  aCtx.fillStyle = '#e6ad25';
  aCtx.fillRect(w * 0.068, 0, w * 0.013, h);
  aCtx.fillRect(w * 0.919, 0, w * 0.013, h);

  // Center inner yellow lines flanking divider
  aCtx.fillStyle = '#e6ad25';
  aCtx.fillRect(w * 0.456, 0, w * 0.011, h);
  aCtx.fillRect(w * 0.533, 0, w * 0.011, h);

  // White dashed lane dividers (2 lanes per direction)
  aCtx.fillStyle = '#e8ecf2';
  const laneXs = [0.262, 0.728];
  for (const lx of laneXs) {
    for (let y = 0; y < h; y += 256) {
      aCtx.fillRect(w * lx, y + 36, w * 0.01, 128);
    }
  }

  // Painted paint-lines are slightly smoother on roughness map
  rCtx.fillStyle = 'rgba(95,95,95,0.5)';
  rCtx.fillRect(w * 0.068, 0, w * 0.013, h);
  rCtx.fillRect(w * 0.919, 0, w * 0.013, h);

  return {
    albedo: configureColorTex(ac, maxAniso, 1, 3),
    roughness: configureDataTex(rc, maxAniso, 1, 3),
    bump: configureDataTex(bc, maxAniso, 1, 3),
  };
}

export function createGroundTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#334c29';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle Indonesian rice-terrace & grass strip bands
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = y % 128 === 0 ? '#3a572d' : '#2e4724';
    ctx.fillRect(0, y, 512, 62);
    ctx.fillStyle = 'rgba(20, 32, 16, 0.25)';
    ctx.fillRect(0, y + 60, 512, 4);
  }

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const lum = rand() > 0.5 ? 'rgba(110,145,70,0.16)' : 'rgba(18,28,14,0.22)';
    ctx.fillStyle = lum;
    ctx.fillRect(x, y, 3 + rand() * 6, 3 + rand() * 6);
  }

  return configureColorTex(c, maxAniso, 12, 24);
}

export function createBusLiveryTexture(livery: LiveryConfig, maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);

  // Base metallic gradient body
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, livery.primary);
  bg.addColorStop(0.68, livery.primary);
  bg.addColorStop(1, livery.secondary);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Lower skirt secondary band
  ctx.fillStyle = livery.secondary;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // Sweeping Indonesian Jetbus-inspired livery ribbons
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.bezierCurveTo(w * 0.32, h * 0.55, w * 0.58, h * 0.34, w, h * 0.14);
  ctx.lineTo(w, h * 0.34);
  ctx.bezierCurveTo(w * 0.62, h * 0.58, w * 0.36, h * 0.78, 0, h * 0.90);
  ctx.closePath();
  ctx.fillStyle = livery.stripe;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, h * 0.79);
  ctx.bezierCurveTo(w * 0.35, h * 0.62, w * 0.64, h * 0.42, w, h * 0.24);
  ctx.lineTo(w, h * 0.285);
  ctx.bezierCurveTo(w * 0.64, h * 0.48, w * 0.36, h * 0.69, 0, h * 0.845);
  ctx.closePath();
  ctx.fillStyle = livery.accent;
  ctx.fill();

  // Sharp forward accent slash
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.96);
  ctx.lineTo(w * 0.48, h * 0.66);
  ctx.lineTo(w * 0.56, h * 0.66);
  ctx.lineTo(w * 0.18, h * 0.96);
  ctx.closePath();
  ctx.fillStyle = livery.accent;
  ctx.fill();
  ctx.restore();

  // Luggage compartment panel seams & chrome latches
  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = 3;
  for (const px of [210, 385, 560, 735]) {
    ctx.beginPath();
    ctx.moveTo(px, h * 0.66);
    ctx.lineTo(px, h * 0.94);
    ctx.stroke();

    // Small handle recess
    ctx.fillStyle = 'rgba(20,25,32,0.75)';
    ctx.fillRect(px + 28, h * 0.83, 28, 9);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px + 32, h * 0.834, 20, 4);
  }
  ctx.beginPath();
  ctx.moveTo(190, h * 0.66);
  ctx.lineTo(790, h * 0.66);
  ctx.stroke();

  // Side engine rear vent louvres
  ctx.fillStyle = 'rgba(10,14,20,0.65)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(w * 0.86, h * (0.58 + i * 0.045), w * 0.095, 10);
  }

  // Subtle side reflective safety dashes (standard Kemenhub RI bus striping)
  for (let x = 35; x < w - 35; x += 62) {
    ctx.fillStyle = (Math.floor(x / 62) % 2 === 0) ? '#f59e0b' : '#ffffff';
    ctx.fillRect(x, h * 0.945, 36, 10);
  }

  // Crisp PO Brand Name Typography on the side body below window beltline
  ctx.fillStyle = livery.textDark ? '#0f2338' : '#f8fafc';
  ctx.font = '700 48px "Chakra Petch", sans-serif';
  ctx.letterSpacing = '2px';
  ctx.fillText(livery.name.toUpperCase(), 195, h * 0.56);

  ctx.fillStyle = livery.accent;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`EXECUTIVE SHD  •  ${livery.route.toUpperCase()}`, 198, h * 0.625);

  return configureColorTex(c, maxAniso);
}

export function createLedSignTexture(text: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, 512, 96);

  // Subtle LED matrix grid
  ctx.fillStyle = 'rgba(255,160,30,0.08)';
  for (let x = 4; x < 512; x += 8) {
    for (let y = 4; y < 96; y += 8) {
      ctx.fillRect(x, y, 4, 4);
    }
  }

  ctx.font = '700 38px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(text, 256, 48);

  return configureColorTex(c, maxAniso);
}

export function createPlateTexture(plate: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 80);
  // Modern Indonesian white license plate with black text
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 72);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 38px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, 128, 36);

  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('08 · 29', 128, 63);

  return configureColorTex(c, maxAniso);
}

export function createHighwaySignTexture(topText: string, subText: string, bgColor: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 72px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topText, 512, 98);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 40px "Chakra Petch", sans-serif';
  ctx.fillText(subText, 512, 178);

  return configureColorTex(c, maxAniso);
}

export function createBillboardTexture(title: string, sub: string, bgHex: string, accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, bgHex);
  g.addColorStop(1, '#0c1118');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 238, 512, 18);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 56px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 104);

  ctx.fillStyle = accentHex;
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sub, 256, 170);

  return configureColorTex(c, maxAniso);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createDashboardTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 192);
  ctx.fillStyle = '#0c1017';
  ctx.fillRect(0, 0, 512, 192);

  // Subtle gauge rings
  const drawDial = (cx: number, cy: number, r: number, color: string, label: string) => {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 1.55);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 18px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + 8);
  };

  drawDial(115, 98, 52, '#38bdf8', 'KM/H');
  drawDial(245, 98, 52, '#f59e0b', 'RPM');

  // Mini GPS / Infotainment screen on right
  ctx.fillStyle = '#111d2e';
  ctx.fillRect(330, 38, 152, 114);
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 3;
  ctx.strokeRect(330, 38, 152, 114);

  // Stylized route line on GPS screen
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(355, 132);
  ctx.bezierCurveTo(380, 95, 420, 88, 455, 56);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(402, 92, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TRANS JAWA', 340, 56);

  return configureColorTex(c, maxAniso);
}

export function createWindowGridAlphaTexture(maxAniso: number): THREE.CanvasTexture {
  // Subtle chrome pillar reflection tint texture for passenger side windows
  const [c, ctx] = makeCanvas(512, 128);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#070b12');
  g.addColorStop(0.5, '#101b29');
  g.addColorStop(1, '#05080d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);

  // Window mullions / pillars
  ctx.fillStyle = '#06070a';
  for (let x = 0; x <= 512; x += 64) {
    ctx.fillRect(x - 3, 0, 6, 128);
  }
  // Upper subtle curtain shadow strip
  ctx.fillStyle = 'rgba(245,158,11,0.14)';
  ctx.fillRect(0, 8, 512, 14);

  return configureColorTex(c, maxAniso);
}
