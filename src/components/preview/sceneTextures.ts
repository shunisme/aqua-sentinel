import * as THREE from 'three';

/** Surfaces for the live preview, painted in code so nothing has to be downloaded. */

type Paint = (g: CanvasRenderingContext2D, w: number, h: number, random: () => number) => void;

function painted(w: number, h: number, paint: Paint, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  // Seeded, so the same grain shows on every visit.
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  paint(canvas.getContext('2d')!, w, h, random);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export type Edge = 'left' | 'right' | 'top' | 'bottom';

/** Darkens edges where two panels meet, the soft shade that a corner has in daylight. */
function shadeEdges(g: CanvasRenderingContext2D, w: number, h: number, edges: Partial<Record<Edge, number>>, strength = 0.42) {
  g.globalCompositeOperation = 'multiply';
  (Object.keys(edges) as Edge[]).forEach((edge) => {
    const size = edges[edge]!;
    const line: Record<Edge, [number, number, number, number]> = {
      left: [0, 0, w * size, 0],
      right: [w, 0, w * (1 - size), 0],
      top: [0, 0, 0, h * size],
      bottom: [0, h, 0, h * (1 - size)],
    };
    const fade = g.createLinearGradient(...line[edge]);
    for (let i = 0; i <= 6; i++) {
      const k = i / 6;
      const v = Math.round(255 * (1 - strength * (1 - k) ** 2.4));
      fade.addColorStop(k, `rgb(${v},${v},${v})`);
    }
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
  });
  g.globalCompositeOperation = 'source-over';
}

export const paintedPanel = (color: string, edges: Partial<Record<Edge, number>>) =>
  painted(1024, 640, (g, w, h, random) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.02)';
      g.fillRect(random() * w, random() * h, 40 + random() * 160, 1);
    }
    shadeEdges(g, w, h, edges, 0.5);
  });

/** Oak veneer with the grain along the width. */
export const oak = (edges: Partial<Record<Edge, number>> = {}) =>
  painted(1024, 512, (g, w, h, random) => {
    g.fillStyle = '#c79a68';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = random() * h;
      const bow = (random() - 0.5) * 26;
      const phase = random() * 6;
      g.strokeStyle = random() > 0.42 ? `rgba(110,68,32,${0.05 + random() * 0.14})` : `rgba(240,208,160,${0.05 + random() * 0.14})`;
      g.lineWidth = 0.6 + random() * 2.6;
      g.beginPath();
      for (let x = -8; x <= w + 8; x += 32) {
        const yy = y + Math.sin(x * 0.004 + phase) * bow + Math.sin(x * 0.019 + phase * 2) * 2;
        if (x < 0) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      g.stroke();
    }
    // Pores
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(86,50,22,${0.08 + random() * 0.18})`;
      g.fillRect(random() * w, random() * h, 5 + random() * 22, 0.9);
    }
    shadeEdges(g, w, h, edges, 0.5);
  });

/** Pale stone with darker and lighter chips. */
export const stone = () =>
  painted(1024, 1024, (g, w, h, random) => {
    g.fillStyle = '#d9d8d2';
    g.fillRect(0, 0, w, h);
    const tones = ['#a9aca8', '#f1f0ea', '#6f7776', '#bfae92', '#ecebe5', '#b9bdb9'];
    for (let i = 0; i < 5200; i++) {
      const r = 0.8 + random() ** 3 * 9;
      g.fillStyle = tones[Math.floor(random() * tones.length)];
      g.globalAlpha = 0.35 + random() * 0.5;
      g.beginPath();
      g.ellipse(random() * w, random() * h, r, r * (0.45 + random() * 0.55), random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });

const TILE_W = 128;
const TILE_H = 64;
/** Glazed wall tiles: colour, and a height map that sinks the grout and rounds the tile edges. */
export function tiles() {
  const each = (w: number, h: number, draw: (x: number, y: number) => void) => {
    for (let row = 0; row * TILE_H < h; row++) for (let x = (row % 2) * -(TILE_W / 2); x < w; x += TILE_W) draw(x, row * TILE_H);
  };
  const color = painted(1024, 256, (g, w, h, random) => {
    g.fillStyle = '#c9cfcb';
    g.fillRect(0, 0, w, h);
    each(w, h, (x, y) => {
      const l = 84 + random() * 6;
      const glaze = g.createLinearGradient(x, y, x + 20, y + TILE_H);
      glaze.addColorStop(0, `hsl(${165 + random() * 14} 14% ${l + 2}%)`);
      glaze.addColorStop(1, `hsl(${165 + random() * 14} 15% ${l - 3}%)`);
      g.fillStyle = glaze;
      g.fillRect(x + 1.5, y + 1.5, TILE_W - 3, TILE_H - 3);
    });
  });
  const height = painted(1024, 256, (g, w, h, random) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    each(w, h, (x, y) => {
      for (let i = 0; i < 5; i++) {
        const v = Math.round(255 * Math.sqrt((i + 1) / 5) * (0.94 + random() * 0.02));
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x + 1 + i, y + 1 + i, TILE_W - 2 - i * 2, TILE_H - 2 - i * 2);
      }
    });
  }, false);
  return { color, height };
}

/** Fine scratches along one direction, for brushed steel, and blotches for handled copper. */
export const brushed = () =>
  painted(512, 512, (g, w, h, random) => {
    g.fillStyle = '#8c8c8c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(80 + random() * 110);
      g.fillStyle = `rgba(${v},${v},${v},0.3)`;
      g.fillRect(random() * w - 60, random() * h, 60 + random() * 260, 1);
    }
  }, false);

export const tarnish = () =>
  painted(512, 128, (g, w, h, random) => {
    g.fillStyle = '#5c5c5c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 4 + random() * 26;
      const v = random() > 0.5 ? 150 : 40;
      const spot = g.createRadialGradient(x, y, 0, x, y, r);
      spot.addColorStop(0, `rgba(${v},${v},${v},0.28)`);
      spot.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = spot;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, false);

/** A soft dark patch, laid under things that stand on a surface. */
export const contactShadow = () =>
  painted(256, 256, (g, w, h) => {
    const fade = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgba(12,18,20,${(1 - i / 8) ** 1.8})`);
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
  });

/** What the metal and the water reflect: a pale room with a tall window, a ceiling light and a dark doorway. */
export function roomLight(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  const parts: Array<{ dispose(): void }> = [];
  const panel = (w: number, h: number, color: string, power: number, x: number, y: number, z: number) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 1, 0);
    room.add(mesh);
    parts.push(geometry, material);
  };
  const walls = new THREE.BoxGeometry(24, 14, 24);
  const paint = ['#9aa4a5', '#a8a196', '#c9cecd', '#5d564d', '#8d9799', '#8f9a9b'].map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }));
  room.add(new THREE.Mesh(walls, paint));
  parts.push(walls, ...paint);
  // Window with a cross bar, to the left of the viewer
  [[-2.3, 1.7], [2.3, 1.7], [-2.3, -2.7], [2.3, -2.7]].forEach(([dx, dy]) => panel(4.1, 3.9, '#eaf4ff', 9, -9.5 + dx * 0.55, 3 + dy, 7 + dx * 0.8));
  panel(7, 3.2, '#fff4e2', 7, 2.5, 6.6, 2.5);
  panel(1.1, 9, '#fff8ee', 5, 10.5, 1, 6);
  panel(3.4, 8, '#1b2022', 1, 5, -1, 11.5);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.02);
  pmrem.dispose();
  parts.forEach((p) => p.dispose());
  return target;
}
