/* util.js - small helpers shared by every module */
'use strict';
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (x, d = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));

// small deterministic RNG (mulberry32) so a voyage can be replayed
function makeRng(seed) {
  let a = seed >>> 0;
  const f = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('image failed: ' + src.slice(0, 40)));
    im.src = src;
  });
}

// inverse bilinear mapping: point p inside quad q=[p00,p10,p11,p01] -> (s,t) in [0,1]^2 (or null)
// q ordered TL, TR, BR, BL like the renderer's anchors.
function quadLocal(q, px, py) {
  const [A, B, C, D] = q; // A=TL B=TR C=BR D=BL
  let s = 0.5, t = 0.5;
  for (let i = 0; i < 12; i++) {
    const x = (1 - s) * (1 - t) * A[0] + s * (1 - t) * B[0] + s * t * C[0] + (1 - s) * t * D[0];
    const y = (1 - s) * (1 - t) * A[1] + s * (1 - t) * B[1] + s * t * C[1] + (1 - s) * t * D[1];
    const dxs = (1 - t) * (B[0] - A[0]) + t * (C[0] - D[0]);
    const dys = (1 - t) * (B[1] - A[1]) + t * (C[1] - D[1]);
    const dxt = (1 - s) * (D[0] - A[0]) + s * (C[0] - B[0]);
    const dyt = (1 - s) * (D[1] - A[1]) + s * (C[1] - B[1]);
    const det = dxs * dyt - dys * dxt;
    if (Math.abs(det) < 1e-9) return null;
    const ex = px - x, ey = py - y;
    s += (ex * dyt - ey * dxt) / det;
    t += (dxs * ey - dys * ex) / det;
  }
  return [s, t];
}
function inPoly(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// rounded rect path helper for 2D canvases
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

// safe localStorage (the sandboxed iframe may forbid it): falls back to memory
const Store = (() => {
  const mem = {};
  return {
    get(k, d) { try { const v = localStorage.getItem(k); if (v !== null) return JSON.parse(v); } catch (e) { /* ignore */ } return k in mem ? mem[k] : d; },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
})();

const FONT_UI = '"Courier New", Courier, monospace';
const FONT_HEAD = 'Anton, Impact, "Arial Narrow", sans-serif';
