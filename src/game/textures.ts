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

/**
 * Generates an equirectangular environment texture matching the active weather preset.
 * Converted through PMREMGenerator to give bus clearcoat paint, chrome, and double glass
 * authentic sunset / rainy-night-city / tropical-day reflections (similar to Blender HDRI IBL).
 */
export function createEquirectEnvTexture(
  skyTop: string,
  skyMid: string,
  skyHorizon: string,
  sunGlow: string,
  isNight: boolean,
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);

  // Sky -> Horizon -> Ground vertical gradient
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, skyTop);
  g.addColorStop(0.32, skyMid);
  g.addColorStop(0.5, skyHorizon);
  g.addColorStop(0.56, isNight ? '#101521' : '#3d3935');
  g.addColorStop(1.0, isNight ? '#04060a' : '#1b1d22');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Bright softbox sun reflection lobe for crisp automotive clearcoat highlights
  const sx = w * 0.28;
  const sy = isNight ? h * 0.36 : h * 0.38;
  const sunRad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 68);
  sunRad.addColorStop(0, '#ffffff');
  sunRad.addColorStop(0.18, sunGlow);
  sunRad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sunRad;
  ctx.fillRect(0, 0, w, h);

  // Secondary city / overhead sky softbox strip so roof & hood catch realistic specular ribbons
  ctx.fillStyle = isNight ? 'rgba(255, 192, 102, 0.55)' : 'rgba(255, 248, 232, 0.42)';
  ctx.fillRect(w * 0.04, h * 0.46, w * 0.92, isNight ? 8 : 5);
  if (isNight) {
    // Glowing sodium & cyan city light reflections wrapping around horizon
    for (let i = 0; i < 18; i++) {
      const lx = (i / 18) * w + 6;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(56,189,248,0.65)' : 'rgba(251,191,36,0.72)';
      ctx.fillRect(lx, h * 0.44 - (i % 4) * 6, 10, 12 + (i % 4) * 6);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-rise Jakarta Sudirman/Thamrin glass curtain wall facade (albedo + emissive window lights).
 */
export function createSkyscraperTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const [ac, aCtx] = makeCanvas(w, h);
  const [ec, eCtx] = makeCanvas(w, h);

  aCtx.fillStyle = '#182433';
  aCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cols = 10;
  const rows = 26;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    // Occasional mechanical dark floor band
    if (r === 8 || r === 17) {
      aCtx.fillStyle = '#0d141d';
      aCtx.fillRect(0, r * rh, w, rh);
      continue;
    }
    const floorLitBias = rand() > 0.35 ? 0.48 : 0.16;
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const lit = rand() < floorLitBias;
      const wx = cIdx * cw + 3;
      const wy = r * rh + 4;
      const ww = cw - 6;
      const wh = rh - 7;

      aCtx.fillStyle = lit ? '#4b5f78' : '#101b29';
      aCtx.fillRect(wx, wy, ww, wh);

      if (lit) {
        const tone = rand();
        eCtx.fillStyle =
          tone < 0.6
            ? '#f5b963' // warm Jakarta office amber
            : tone < 0.85
            ? '#d7e9ff' // cool daylight office tube
            : '#f97316'; // sunset reflection glow
        eCtx.globalAlpha = 0.55 + rand() * 0.45;
        eCtx.fillRect(wx, wy, ww, wh);
      }
    }
  }
  eCtx.globalAlpha = 1;

  // Vertical glass mullions
  aCtx.fillStyle = '#090e15';
  for (let cIdx = 0; cIdx <= cols; cIdx++) {
    aCtx.fillRect(cIdx * cw - 1, 0, 2, h);
  }

  return {
    map: configureColorTex(ac, maxAniso, 1, 1),
    emissiveMap: configureColorTex(ec, maxAniso, 1, 1),
  };
}

/**
 * Subtle sheet-metal panel seam & rivet bump texture for the SHD coach flank.
 */
export function createBusBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 256);

  // Horizontal luggage beltline seam
  ctx.fillStyle = '#404040';
  ctx.fillRect(0, 168, 512, 3);
  ctx.fillStyle = '#a8a8a8';
  ctx.fillRect(0, 171, 512, 2);

  // Vertical luggage bay seams
  for (const px of [105, 192, 280, 368]) {
    ctx.fillStyle = '#3d3d3d';
    ctx.fillRect(px, 168, 2, 78);
    ctx.fillStyle = '#a4a4a4';
    ctx.fillRect(px + 2, 168, 1, 78);
  }

  // Subtle metallic micro-grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect((i * 37) % 512, (i * 53) % 256, 2, 1);
  }

  return configureDataTex(c, maxAniso, 1, 1);
}

/**
 * Soft radial light pool texture for sodium streetlamps & wet-road headlight/brake spill.
 */
export function createLightPoolTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.38, midHex);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural soft drifting tropical cloud layer texture.
 */
export function createCloudLayerTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  let seed = 7731;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 42; i++) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    const r = 32 + rand() * 68;
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.11)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Urban Jakarta city block ground/sidewalk paving texture (subtle concrete & lush green park patches).
 */
export function createCityGroundTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#2d3a2c';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle paved city lot grid blocks
  ctx.strokeStyle = 'rgba(130, 145, 138, 0.24)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(92,122,74,0.16)' : 'rgba(20,26,22,0.22)';
    ctx.fillRect(x, y, 4 + rand() * 8, 4 + rand() * 8);
  }
  return configureColorTex(c, maxAniso, 28, 28);
}

/**
 * Granite & sandstone plaza paver texture for Bundaran HI promenade, Monas, and Kota Tua Fatahillah.
 */
export function createGranitePlazaTexture(maxAniso: number, warmTint = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = warmTint ? '#c7b59a' : '#8d9299';
  ctx.fillRect(0, 0, 512, 512);

  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const shade = ((x / tile + y / tile) % 2 === 0 ? 12 : -10) + ((x * 7 + y * 13) % 9) - 4;
      const r = Math.min(255, Math.max(0, (warmTint ? 196 : 142) + shade));
      const g = Math.min(255, Math.max(0, (warmTint ? 178 : 146) + shade));
      const b = Math.min(255, Math.max(0, (warmTint ? 152 : 152) + shade));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }
  ctx.strokeStyle = 'rgba(40,42,46,0.38)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  return configureColorTex(c, maxAniso, 10, 10);
}

/**
 * Animated Java Sea (Laut Jawa) & Bundaran HI fountain water surface ripple texture.
 */
export function createWaterRippleTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#0e4f6e';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 3199;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 18 + rand() * 56;
    const h = 4 + rand() * 9;
    const g = ctx.createRadialGradient(x, y, 1, x, y, w * 0.5);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(125,211,252,0.34)' : 'rgba(6,38,56,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, h / (w * 0.5));
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.fillRect(x - w * 0.5, y - w * 0.5, w, w);
    ctx.restore();
  }
  return configureColorTex(c, maxAniso, 16, 10);
}

/**
 * Colonial Dutch arched cream stucco facade texture for Kota Tua (Fatahillah Square).
 */
export function createColonialFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#efe5d0';
  ctx.fillRect(0, 0, 512, 256);

  // Warm terracotta lower plinth band
  ctx.fillStyle = '#d4c3a3';
  ctx.fillRect(0, 196, 512, 60);

  // Cornice horizontal moldings
  ctx.fillStyle = '#cbb896';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 118, 512, 10);

  // Tall green-shuttered arched colonial windows (2 rows)
  for (let row = 0; row < 2; row++) {
    const wy = row === 0 ? 34 : 140;
    for (let i = 0; i < 6; i++) {
      const wx = 26 + i * 80;
      // Arched recessed dark glass
      ctx.fillStyle = '#24302c';
      ctx.beginPath();
      ctx.roundRect(wx, wy, 36, 62, [18, 18, 2, 2]);
      ctx.fill();
      // Classic wooden window mullions
      ctx.strokeStyle = '#e5d9c3';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx + 4, wy + 18, 28, 38);
      // Flanking heritage green shutters
      ctx.fillStyle = '#2c5442';
      ctx.fillRect(wx - 10, wy + 16, 9, 46);
      ctx.fillRect(wx + 37, wy + 16, 9, 46);
    }
  }
  return configureColorTex(c, maxAniso, 2, 1);
}

/**
 * Corrugated industrial metal shipping container texture for Tanjung Priok port.
 */
export function createContainerTexture(baseHex: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);

  // Vertical corrugated ribs
  for (let x = 0; x < 256; x += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 10, 4, 108);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(x + 4, 10, 3, 108);
  }
  // Top & bottom frame rails
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 120, 256, 8);
  // Crisp port stencil
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('PRIOK', 18, 36);
  return configureColorTex(c, maxAniso, 1, 1);
}

/**
 * Zebra crosswalk decal texture for Jakarta intersections.
 */
export function createCrosswalkTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(235, 240, 246, 0.88)';
  for (let x = 16; x < 496; x += 44) {
    ctx.fillRect(x, 14, 24, 100);
  }
  return configureColorTex(c, maxAniso, 1, 1);
}

/**
 * Secondary city avenue asphalt texture (clean tileable UV without edge-lock distortion).
 */
export function createAvenueRoadTextures(maxAniso: number): RoadTextureSet {
  const w = 512;
  const h = 512;
  const [ac, aCtx] = makeCanvas(w, h);
  const [rc, rCtx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  aCtx.fillStyle = '#262b33';
  aCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#c4c4c4';
  rCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const aImg = aCtx.getImageData(0, 0, w, h);
  const rImg = rCtx.getImageData(0, 0, w, h);
  const bImg = bCtx.getImageData(0, 0, w, h);
  let seed = 5109;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < w * h; i++) {
    const n = (rand() - 0.5) * 26;
    const p = i * 4;
    aImg.data[p] = Math.max(0, Math.min(255, aImg.data[p] + n));
    aImg.data[p + 1] = Math.max(0, Math.min(255, aImg.data[p + 1] + n));
    aImg.data[p + 2] = Math.max(0, Math.min(255, aImg.data[p + 2] + n));
    const bv = Math.max(0, Math.min(255, 128 + n * 2.1));
    bImg.data[p] = bv;
    bImg.data[p + 1] = bv;
    bImg.data[p + 2] = bv;
    const rv = Math.max(0, Math.min(255, rImg.data[p] + (rand() - 0.5) * 32));
    rImg.data[p] = rv;
    rImg.data[p + 1] = rv;
    rImg.data[p + 2] = rv;
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Soft organic wet puddle patches in roughness (subtle natural sheen, zero harsh dark dots)
  for (let i = 0; i < 6; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const rr = 58 + rand() * 82;
    const pg = rCtx.createRadialGradient(px, py, 8, px, py, rr);
    pg.addColorStop(0, 'rgba(95,95,95,0.42)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    rCtx.fillStyle = pg;
    rCtx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }

  // White edge lines + double amber center + dashed lane lines
  aCtx.fillStyle = '#e5e9ef';
  aCtx.fillRect(w * 0.04, 0, w * 0.015, h);
  aCtx.fillRect(w * 0.945, 0, w * 0.015, h);

  aCtx.fillStyle = '#e6ad25';
  aCtx.fillRect(w * 0.482, 0, w * 0.012, h);
  aCtx.fillRect(w * 0.506, 0, w * 0.012, h);

  aCtx.fillStyle = '#eef2f6';
  for (let y = 0; y < h; y += 128) {
    aCtx.fillRect(w * 0.26, y + 20, w * 0.012, 64);
    aCtx.fillRect(w * 0.728, y + 20, w * 0.012, 64);
  }

  return {
    albedo: configureColorTex(ac, maxAniso, 1, 1),
    roughness: configureDataTex(rc, maxAniso, 1, 1),
    bump: configureDataTex(bc, maxAniso, 1, 1),
  };
}

/**
 * Stripe-free seamless dark slate asphalt matching avenue decks for intersections & Bundaran HI.
 */
export function createPlainAsphaltTextures(maxAniso: number): RoadTextureSet {
  const w = 512;
  const h = 512;
  const [ac, aCtx] = makeCanvas(w, h);
  const [rc, rCtx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  aCtx.fillStyle = '#262b33';
  aCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#c4c4c4';
  rCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const aImg = aCtx.getImageData(0, 0, w, h);
  const rImg = rCtx.getImageData(0, 0, w, h);
  const bImg = bCtx.getImageData(0, 0, w, h);
  let seed = 6217;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < w * h; i++) {
    const n = (rand() - 0.5) * 24;
    const p = i * 4;
    aImg.data[p] = Math.max(0, Math.min(255, aImg.data[p] + n));
    aImg.data[p + 1] = Math.max(0, Math.min(255, aImg.data[p + 1] + n));
    aImg.data[p + 2] = Math.max(0, Math.min(255, aImg.data[p + 2] + n));
    const bv = Math.max(0, Math.min(255, 128 + n * 2.1));
    bImg.data[p] = bv;
    bImg.data[p + 1] = bv;
    bImg.data[p + 2] = bv;
    const rv = Math.max(0, Math.min(255, rImg.data[p] + (rand() - 0.5) * 30));
    rImg.data[p] = rv;
    rImg.data[p + 1] = rv;
    rImg.data[p + 2] = rv;
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    albedo: configureColorTex(ac, maxAniso, 2, 2),
    roughness: configureDataTex(rc, maxAniso, 2, 2),
    bump: configureDataTex(bc, maxAniso, 2, 2),
  };
}

/**
 * Perforated leafy tropical foliage cluster texture (alpha-cutout cards replace lollipop blobs!).
 */
export function createFoliageClusterTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  let seed = 4421;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Paint overlapping individual teardrop tropical leaves radiating from twig center
  const greens = ['#1f4f22', '#2b662b', '#387d32', '#478f37', '#255c27'];
  for (let i = 0; i < 88; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 88;
    const lx = 128 + Math.cos(angle) * dist;
    const ly = 128 + Math.sin(angle) * dist;
    const len = 18 + rand() * 20;
    const wid = 8 + rand() * 9;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle + (rand() - 0.5) * 0.9);
    ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
    ctx.fill();
    // Subtle sunlit midrib highlight on top leaves
    if (rand() > 0.55) {
      ctx.strokeStyle = 'rgba(134, 210, 96, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-len * 0.7, 0);
      ctx.lineTo(len * 0.7, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  return configureColorTex(c, maxAniso, 1, 1);
}

/**
 * Feathered serrated tropical coconut palm frond alpha texture.
 */
export function createPalmFrondTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  // Central arching woody stem (rachis)
  ctx.fillStyle = '#4c6b27';
  ctx.fillRect(124, 16, 8, 490);

  // Pairs of individual tapering serrated leaflets fanning outward along the stem
  for (let y = 30; y < 480; y += 16) {
    const t = (y - 30) / 450; // 0 tip -> 1 base
    const env = Math.sin(t * Math.PI * 0.92 + 0.1);
    const leafLen = 28 + env * 92;
    const shade = t < 0.45 ? '#3e7d2e' : '#2d6324';
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(
        128 + side * leafLen * 0.55,
        y - 12,
        128 + side * leafLen,
        y - 26,
      );
      ctx.quadraticCurveTo(
        128 + side * leafLen * 0.55,
        y - 1,
        128,
        y + 8,
      );
      ctx.closePath();
      ctx.fill();
    }
  }
  return configureColorTex(c, maxAniso, 1, 1);
}

/**
 * Fibrous ringed tropical tree bark texture.
 */
export function createBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#5c432d';
  ctx.fillRect(0, 0, 128, 256);

  let seed = 6611;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < 256; y += 10) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(35,24,14,0.34)' : 'rgba(130,98,68,0.22)';
    ctx.fillRect(0, y, 128, 3 + rand() * 3);
  }
  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = 'rgba(25,16,8,0.18)';
    ctx.fillRect(x, 0, 2, 256);
  }
  return configureColorTex(c, maxAniso, 1, 2);
}

/**
 * Crushed granite railway ballast bed with concrete sleepers/ties texture.
 */
export function createBallastTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4e4b45';
  ctx.fillRect(0, 0, 256, 256);

  let seed = 9183;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Scattered gravel stones
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const s = 2 + rand() * 3.5;
    const shade = Math.floor(62 + rand() * 58);
    ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
    ctx.fillRect(x, y, s, s);
  }
  // Concrete sleeper ties crossing horizontally
  for (let y = 12; y < 256; y += 32) {
    ctx.fillStyle = '#73706a';
    ctx.fillRect(28, y, 200, 12);
    ctx.fillStyle = '#3d3b38';
    ctx.fillRect(28, y + 12, 200, 3);
    // Steel rail clamp pads
    ctx.fillStyle = '#25262a';
    ctx.fillRect(66, y - 1, 14, 14);
    ctx.fillRect(176, y - 1, 14, 14);
  }
  return configureColorTex(c, maxAniso, 1, 2);
}

/**
 * Detailed textured flank for Indonesian KRL Commuter Line, KAI Eksekutif & MRT Jakarta Ratangga trains.
 */
export function createTrainSideTexture(
  variant: 'krl' | 'kai' | 'mrt',
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);

  // Metallic brushed stainless steel base
  const metalGrad = ctx.createLinearGradient(0, 0, 0, 256);
  metalGrad.addColorStop(0, '#cfd6de');
  metalGrad.addColorStop(0.28, '#e8edf2');
  metalGrad.addColorStop(0.55, '#b8c1cc');
  metalGrad.addColorStop(0.88, '#9aa5b2');
  metalGrad.addColorStop(1, '#58626e');
  ctx.fillStyle = metalGrad;
  ctx.fillRect(0, 0, 1024, 256);

  // Horizontal stainless steel corrugation ribs (authentic KRL/MRT look)
  for (let y = 18; y < 238; y += 10) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, y, 1024, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(0, y + 2, 1024, 2);
  }

  // Authentic livery stripes
  if (variant === 'krl') {
    ctx.fillStyle = '#dc2626'; // KRL Commuter red header & lower band
    ctx.fillRect(0, 0, 1024, 34);
    ctx.fillRect(0, 166, 1024, 48);
    ctx.fillStyle = '#facc15'; // Iconic bright yellow safety stripe
    ctx.fillRect(0, 152, 1024, 16);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 214, 1024, 24);
  } else if (variant === 'kai') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 1024, 232);
    ctx.fillStyle = '#1d4ed8'; // KAI corporate royal blue ribbon
    ctx.fillRect(0, 148, 1024, 42);
    ctx.fillStyle = '#f97316'; // KAI signature orange slash accent
    ctx.fillRect(0, 190, 1024, 18);
    ctx.fillStyle = '#0f2d5e';
    ctx.fillRect(0, 0, 1024, 24);
  } else {
    // MRT Jakarta Ratangga sleek silver & azure blue
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, 1024, 26);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 154, 1024, 38);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 192, 1024, 12);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 214, 1024, 28);
  }

  // Sliding double passenger doors (3 per side on KRL/MRT, 2 end doors on KAI)
  const doorPositions = variant === 'kai' ? [46, 916] : [132, 472, 812];
  for (const dx of doorPositions) {
    const dw = variant === 'kai' ? 62 : 82;
    ctx.fillStyle = variant === 'krl' ? '#b91c1c' : variant === 'kai' ? '#e2e8f0' : '#0c4a6e';
    ctx.fillRect(dx, 42, dw, 192);
    // Rubber center seam & outer frame
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(dx, 42, dw, 192);
    if (variant !== 'kai') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(dx + dw * 0.5 - 2, 42, 4, 192);
    }
    // Door windows with warm interior light tint
    const g = ctx.createLinearGradient(0, 60, 0, 132);
    g.addColorStop(0, '#0f2238');
    g.addColorStop(1, '#334e68');
    ctx.fillStyle = g;
    if (variant === 'kai') {
      ctx.beginPath();
      ctx.roundRect(dx + 12, 62, dw - 24, 62, 6);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(dx + 10, 62, dw * 0.5 - 16, 68, 6);
      ctx.roundRect(dx + dw * 0.5 + 6, 62, dw * 0.5 - 16, 68, 6);
      ctx.fill();
    }
  }

  // Panoramic tinted passenger windows with subtle warm interior glow & mullions
  const winStarts =
    variant === 'kai'
      ? [148, 250, 352, 454, 556, 658, 760]
      : [26, 236, 344, 578, 686, 916];
  const winW = variant === 'kai' ? 86 : 92;
  for (const wx of winStarts) {
    // Dark rubber gasket frame
    ctx.fillStyle = '#0e1726';
    ctx.beginPath();
    ctx.roundRect(wx - 4, 56, winW + 8, 82, 8);
    ctx.fill();
    // Glass interior warm ambient reflection
    const wg = ctx.createLinearGradient(wx, 58, wx, 134);
    wg.addColorStop(0, '#12263f');
    wg.addColorStop(0.45, '#2b4a6c');
    wg.addColorStop(1, '#f3d6a4');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(wx, 60, winW, 74, 5);
    ctx.fill();
    // Diagonal sunlight specular glint
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(wx + 12, 60);
    ctx.lineTo(wx + 32, 60);
    ctx.lineTo(wx + 10, 134);
    ctx.lineTo(wx, 134);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp corporate destination badge & stencil text
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px "Chakra Petch", sans-serif';
  const label =
    variant === 'krl'
      ? 'KRL COMMUTER LINE'
      : variant === 'kai'
        ? 'KAI ARGO EKSEKUTIF'
        : 'MRT JAKARTA RATANGGA';
  ctx.fillText(label, variant === 'kai' ? 390 : 395, 178);

  return configureColorTex(c, maxAniso, 1, 1);
}

/**
 * Detailed front cab texture (wraparound windshield, glowing destination LED, safety chevron & headlights).
 */
export function createTrainFrontTexture(
  variant: 'krl' | 'kai' | 'mrt',
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = variant === 'krl' ? '#dc2626' : variant === 'kai' ? '#f8fafc' : '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);

  // Dark upper forehead housing destination LED
  ctx.fillStyle = '#0c1118';
  ctx.fillRect(16, 18, 224, 118);

  // LED destination headsign board
  ctx.fillStyle = '#080c12';
  ctx.fillRect(36, 26, 184, 24);
  ctx.fillStyle = variant === 'krl' ? '#f97316' : variant === 'kai' ? '#38bdf8' : '#22c55e';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const dest =
    variant === 'krl' ? 'JAK-KOTA / BOGOR' : variant === 'kai' ? 'GAMBIR EKSEKUTIF' : 'LEBAK BULUS';
  ctx.fillText(dest, 128, 43);

  // Panoramic cab windshield glass
  const wg = ctx.createLinearGradient(0, 56, 0, 128);
  wg.addColorStop(0, '#0f2744');
  wg.addColorStop(0.55, '#1e3a5f');
  wg.addColorStop(1, '#476b8f');
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.roundRect(24, 56, 208, 72, 10);
  ctx.fill();
  // Diagonal glass reflection
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(44, 58, 28, 68);
  ctx.fillRect(80, 58, 10, 68);

  // Bold chevron safety nose stripes
  if (variant === 'krl') {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 146, 256, 56);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, 146);
    ctx.lineTo(128, 212);
    ctx.lineTo(256, 146);
    ctx.lineTo(256, 168);
    ctx.lineTo(128, 232);
    ctx.lineTo(0, 168);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 'mrt') {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 144, 256, 48);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 192, 256, 16);
  } else {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 150, 256, 42);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 192, 256, 18);
  }

  // Twin bright LED headlights & red marker lamps
  for (const sx of [44, 212]) {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(sx, 182, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(sx, 182, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(72, 174, 18, 12);
  ctx.fillRect(166, 174, 18, 12);

  // Lower steel cowcatcher bumper grille
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(28, 224, 200, 24);
  for (let gx = 42; gx < 216; gx += 20) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(gx, 228, 10, 16);
  }

  return configureColorTex(c, maxAniso, 1, 1);
}

/**
 * High-contrast volumetric-feel cumulus cloud bank texture for realistic skies.
 */
export function createCloudPuffTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  let seed = 3307;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 24; i++) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    // Cluster 5 overlapping puffy lobes per cloud
    const lobes = 5 + Math.floor(rand() * 4);
    for (let k = 0; k < lobes; k++) {
      const lx = cx + (rand() - 0.5) * 86;
      const ly = cy + (rand() - 0.5) * 34;
      const r = 26 + rand() * 42;
      const g = ctx.createRadialGradient(lx, ly - r * 0.2, r * 0.08, lx, ly, r);
      g.addColorStop(0.0, 'rgba(255,255,255,0.68)');
      g.addColorStop(0.55, 'rgba(240,245,252,0.34)');
      g.addColorStop(1.0, 'rgba(220,232,245,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Feathered longitudinal + transverse headlight air beam texture
 * so beams fade smoothly to 0% alpha with zero sharp polygonal edges.
 */
export function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.clearRect(0, 0, 128, 256);

  // Longitudinal fade: bright warm white at bottom (lamp lens, v=0 / y=256) fading to 0 at tip (y=0)
  const vGrad = ctx.createLinearGradient(0, 256, 0, 0);
  vGrad.addColorStop(0.0, 'rgba(255, 248, 224, 0.55)');
  vGrad.addColorStop(0.18, 'rgba(255, 240, 200, 0.28)');
  vGrad.addColorStop(0.55, 'rgba(255, 232, 180, 0.08)');
  vGrad.addColorStop(1.0, 'rgba(255, 225, 165, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 128, 256);

  // Soft horizontal edge fade so cone sides never show hard seams
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
  hGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
  hGrad.addColorStop(0.72, 'rgba(255,255,255,0.72)');
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 128, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Wide soft twin-lobed LED headlight spill decal projected onto asphalt ahead of the bus.
 * Completely feathered to 0 alpha on all edges.
 */
export function createHeadlightGroundPoolTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Left and right soft elliptical headlight pools merging naturally ahead
  for (const cx of [86, 170]) {
    ctx.save();
    ctx.translate(cx, 170);
    ctx.scale(0.82, 1.45);
    const g = ctx.createRadialGradient(0, 18, 4, 0, -18, 92);
    g.addColorStop(0.0, 'rgba(255, 248, 222, 0.72)');
    g.addColorStop(0.28, 'rgba(255, 238, 192, 0.36)');
    g.addColorStop(0.65, 'rgba(255, 224, 165, 0.10)');
    g.addColorStop(1.0, 'rgba(255, 220, 155, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -10, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Smooth perimeter mask so bottom edge at bumper and far edge fade gently
  ctx.globalCompositeOperation = 'destination-in';
  const vMask = ctx.createLinearGradient(0, 0, 0, 256);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.25, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.84, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}


