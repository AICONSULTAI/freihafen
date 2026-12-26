/* Kollision, Bewegung, Strahlen und Granatenflug. Ohne DOM und three.
   Körper: um y gedrehte Quader und Keile. Lokal: lx = dx*c - dz*s, lz = dx*s + dz*c. */
import { FIGUR, BEWEGUNG, klemme } from './konfig.js';

const ZELLE = 4, TEIL = 1 / 60, HAFT = .32;
const BODEN = { id: -1, art: 'boden' }, SEE = { id: -2, art: 'wasser' };
const { radius: R, hoehe: H, stufe: STUFE } = FIGUR;

export class Welt {
  constructor(karte) {
    this.grenzen = karte.grenzen; this.wasser = karte.wasser || null;   // {vorn, hoehe}: nördlich von z = vorn liegt Wasser
    this.koerper = karte.koerper.map(k => {
      const c = Math.cos(k.dreh), s = Math.sin(k.dreh), hb = k.b / 2, ht = k.t / 2;
      return { k, x: k.x, z: k.z, y0: k.y, y1: k.y + k.h, h: k.h, hb, ht, c, s, rampe: k.form === 'rampe', luft: k.art === 'unsichtbar',
        ax: Math.abs(c) * hb + Math.abs(s) * ht, az: Math.abs(s) * hb + Math.abs(c) * ht, marke: 0 };
    });
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const q of this.koerper) { x0 = Math.min(x0, q.x - q.ax); x1 = Math.max(x1, q.x + q.ax); z0 = Math.min(z0, q.z - q.az); z1 = Math.max(z1, q.z + q.az); }
    this.x0 = x0 - 1; this.z0 = z0 - 1;
    this.nx = Math.ceil((x1 + 1 - this.x0) / ZELLE); this.nz = Math.ceil((z1 + 1 - this.z0) / ZELLE);
    this.gitter = Array.from({ length: this.nx * this.nz }, () => []);
    for (const q of this.koerper)
      for (let j = this._j(q.z - q.az); j <= this._j(q.z + q.az); j++)
        for (let i = this._i(q.x - q.ax); i <= this._i(q.x + q.ax); i++) this.gitter[j * this.nx + i].push(q);
    this.marke = 0; this.liste = []; this.anzahl = 0;
    this.tn = 0; this.n = [0, 0, 0]; this.getroffen = null;
  }
  _i(x) { return klemme(Math.floor((x - this.x0) / ZELLE), 0, this.nx - 1); }
  _j(z) { return klemme(Math.floor((z - this.z0) / ZELLE), 0, this.nz - 1); }

  /* Körper in der Nähe nach this.liste[0 … anzahl-1] */
  _nah(x, z, r) {
    const m = ++this.marke, i1 = this._i(x + r), j1 = this._j(z + r);
    let n = 0;
    for (let j = this._j(z - r); j <= j1; j++)
      for (let i = this._i(x - r); i <= i1; i++) {
        const zelle = this.gitter[j * this.nx + i];
        for (let a = 0; a < zelle.length; a++) { const q = zelle[a]; if (q.marke !== m) { q.marke = m; this.liste[n++] = q; } }
      }
    this.anzahl = n;
  }

  /* Eintritt des Strahls in einen Körper vor best → t (Normale in this.n), sonst best */
  _schnitt(q, ox, oy, oz, dx, dy, dz, best) {
    const px = ox - q.x, pz = oz - q.z;
    const lx = px * q.c - pz * q.s, lz = px * q.s + pz * q.c, ex = dx * q.c - dz * q.s, ez = dx * q.s + dz * q.c;
    let a = 0, b = best, fl = 0;
    if (ex !== 0) {
      let t0 = (-q.hb - lx) / ex, t1 = (q.hb - lx) / ex;
      if (t0 > t1) { const h = t0; t0 = t1; t1 = h; }
      if (t0 > a) { a = t0; fl = 1; } if (t1 < b) b = t1;
    } else if (lx < -q.hb || lx > q.hb) return best;
    if (ez !== 0) {
      let t0 = (-q.ht - lz) / ez, t1 = (q.ht - lz) / ez;
      if (t0 > t1) { const h = t0; t0 = t1; t1 = h; }
      if (t0 > a) { a = t0; fl = 3; } if (t1 < b) b = t1;
    } else if (lz < -q.ht || lz > q.ht) return best;
    if (dy !== 0) {
      let t0 = (q.y0 - oy) / dy, t1 = (q.y1 - oy) / dy;
      if (t0 > t1) { const h = t0; t0 = t1; t1 = h; }
      if (t0 > a) { a = t0; fl = 2; } if (t1 < b) b = t1;
    } else if (oy < q.y0 || oy > q.y1) return best;
    if (a > b) return best;
    let m = 0;
    if (q.rampe) {
      m = q.h / (2 * q.hb);
      const f = oy - q.y0 - m * (lx + q.hb), g = dy - m * ex;   // ≤ 0 liegt unter der Schräge
      if (g !== 0) { const t = -f / g; if (g < 0) { if (t > a) { a = t; fl = 4; } } else if (t < b) b = t; }
      else if (f > 0) return best;
      if (a > b) return best;
    }
    if (a >= best) return best;
    const n = this.n;
    if (fl === 0) { n[0] = -dx; n[1] = -dy; n[2] = -dz; }
    else if (fl === 1) { const v = ex > 0 ? -1 : 1; n[0] = v * q.c; n[1] = 0; n[2] = -v * q.s; }
    else if (fl === 3) { const v = ez > 0 ? -1 : 1; n[0] = v * q.s; n[1] = 0; n[2] = v * q.c; }
    else if (fl === 2) { n[0] = 0; n[1] = dy > 0 ? -1 : 1; n[2] = 0; }
    else { const l = Math.hypot(m, 1), u = -m / l; n[0] = u * q.c; n[1] = 1 / l; n[2] = -u * q.s; }
    return a;
  }

  /* Gitter entlang des Strahls ablaufen; setzt this.tn / this.getroffen. eilig: erster Treffer genügt. */
  _lauf(ox, oy, oz, dx, dy, dz, max, eilig) {
    let best = max, wer = null;
    const nx = this.nx, x0 = this.x0, z0 = this.z0;
    let ein = 0, aus = max;
    if (dx !== 0) { let a = (x0 - ox) / dx, b = (x0 + nx * ZELLE - ox) / dx; if (a > b) { const h = a; a = b; b = h; } if (a > ein) ein = a; if (b < aus) aus = b; }
    else if (ox < x0 || ox >= x0 + nx * ZELLE) aus = -1;
    if (dz !== 0) { let a = (z0 - oz) / dz, b = (z0 + this.nz * ZELLE - oz) / dz; if (a > b) { const h = a; a = b; b = h; } if (a > ein) ein = a; if (b < aus) aus = b; }
    else if (oz < z0 || oz >= z0 + this.nz * ZELLE) aus = -1;
    if (ein <= aus) {
      const m = ++this.marke;
      let i = this._i(ox + dx * ein), j = this._j(oz + dz * ein);
      const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
      const di = dx !== 0 ? Math.abs(ZELLE / dx) : Infinity, dj = dz !== 0 ? Math.abs(ZELLE / dz) : Infinity;
      let ti = dx !== 0 ? (x0 + (i + (dx > 0 ? 1 : 0)) * ZELLE - ox) / dx : Infinity;
      let tj = dz !== 0 ? (z0 + (j + (dz > 0 ? 1 : 0)) * ZELLE - oz) / dz : Infinity;
      for (;;) {
        const zelle = this.gitter[j * nx + i];
        for (let a = 0; a < zelle.length; a++) {
          const q = zelle[a];
          if (q.marke === m || q.luft) continue;
          q.marke = m;
          const t = this._schnitt(q, ox, oy, oz, dx, dy, dz, best);
          if (t < best) { best = t; wer = q; if (eilig) { this.tn = t; this.getroffen = q; return true; } }
        }
        const naechste = ti < tj ? ti : tj;
        if (naechste >= best || naechste > aus) break;
        if (ti < tj) { i += si; ti += di; if (i < 0 || i >= nx) break; }
        else { j += sj; tj += dj; if (j < 0 || j >= this.nz) break; }
      }
    }
    this.tn = best; this.getroffen = wer;
    return wer !== null;
  }

  strahl(ox, oy, oz, dx, dy, dz, max = 500) {
    this._lauf(ox, oy, oz, dx, dy, dz, max, false);
    let t = this.tn, koerper = this.getroffen?.k ?? null;
    let nx = this.n[0], ny = this.n[1], nz = this.n[2];
    if (dy < 0 && oy >= 0) {
      let tb = -oy / dy, stoff = BODEN;
      if (this.wasser && oz + dz * tb < this.wasser.vorn) { tb = (this.wasser.hoehe - oy) / dy; stoff = SEE; }
      if (tb < t) { t = tb; koerper = stoff; nx = 0; ny = 1; nz = 0; }
    }
    return koerper && { t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, nx, ny, nz, koerper };
  }

  sicht(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return l < 1e-6 || !this._lauf(ax, ay, az, dx / l, dy / l, dz / l, l, true);
  }

  boden(x, z, vonY) {
    this._nah(x, z, 0);
    let y = 0;
    for (let a = 0; a < this.anzahl; a++) {
      const q = this.liste[a], px = x - q.x, pz = z - q.z, lx = px * q.c - pz * q.s, lz = px * q.s + pz * q.c;
      if (Math.abs(lx) > q.hb || Math.abs(lz) > q.ht) continue;
      const o = oben(q, lx);
      if (o > y && o <= vonY + STUFE) y = o;
    }
    return y;
  }

  frei(x, y, z) {
    const g = this.grenzen;
    if (x < g.x[0] || x > g.x[1] || z < g.z[0] || z > g.z[1] || y < -1e-3) return false;
    this._nah(x, z, R);
    for (let a = 0; a < this.anzahl; a++) {
      const q = this.liste[a], px = x - q.x, pz = z - q.z, lx = px * q.c - pz * q.s, lz = px * q.s + pz * q.c;
      const cx = klemme(lx, -q.hb, q.hb), cz = klemme(lz, -q.ht, q.ht);
      if ((lx - cx) ** 2 + (lz - cz) ** 2 >= (R - 1e-3) ** 2) continue;
      if (oben(q, cx) > y + 1e-3 && q.y0 < y + H - 1e-3) return false;
    }
    return true;
  }
}

/* Höhe der Oberseite an der lokalen Stelle lx (auf die Grundfläche geklemmt) */
const oben = (q, lx) => (q.rampe ? q.y0 + q.h * (klemme(lx, -q.hb, q.hb) + q.hb) / (2 * q.hb) : q.y1);

/* Zylinder waagrecht aus allem schieben, was höher als eine Stufe ist; f gleitet an der Fläche */
function schiebe(welt, f) {
  for (let lauf = 0; lauf < 4; lauf++) {
    let bewegt = false;
    for (let a = 0; a < welt.anzahl; a++) {
      const q = welt.liste[a], px = f.x - q.x, pz = f.z - q.z, lx = px * q.c - pz * q.s, lz = px * q.s + pz * q.c;
      const cx = klemme(lx, -q.hb, q.hb), cz = klemme(lz, -q.ht, q.ht), ux = lx - cx, uz = lz - cz, d2 = ux * ux + uz * uz;
      if (d2 >= R * R - 1e-9) continue;
      if (oben(q, cx) <= f.y + STUFE || q.y0 >= f.y + H - 1e-3) continue;
      let ex, ez, weg;
      if (d2 > 1e-10) { const d = Math.sqrt(d2); ex = ux / d; ez = uz / d; weg = Math.min(R - d, .16); }
      else {   // Mittelpunkt steckt drin: sanft zur nächsten Seite
        const tx = q.hb - Math.abs(lx), tz = q.ht - Math.abs(lz);
        if (tx < tz) { ex = lx < 0 ? -1 : 1; ez = 0; weg = Math.min(tx + R, .05); }
        else { ex = 0; ez = lz < 0 ? -1 : 1; weg = Math.min(tz + R, .05); }
      }
      const wx = ex * q.c + ez * q.s, wz = -ex * q.s + ez * q.c;
      f.x += wx * weg; f.z += wz * weg;
      const vn = f.vx * wx + f.vz * wz;
      if (vn < 0) { f.vx -= vn * wx; f.vz -= vn * wz; }
      bewegt = true;
    }
    if (!bewegt) return;
  }
}

function klemmt(welt, x, y, z) {
  for (let a = 0; a < welt.anzahl; a++) {
    const q = welt.liste[a], px = x - q.x, pz = z - q.z, lx = px * q.c - pz * q.s, lz = px * q.s + pz * q.c;
    const cx = klemme(lx, -q.hb, q.hb), cz = klemme(lz, -q.ht, q.ht);
    if ((lx - cx) ** 2 + (lz - cz) ** 2 < (R - 5e-4) ** 2 && oben(q, cx) > y + STUFE && q.y0 < y + H - 1e-3) return true;
  }
  return false;
}

/* Standfläche unter und Decke über dem Zylinder, von der Höhe y aus gesehen */
let stand = 0, decke = Infinity;
function raum(welt, x, z, y) {
  stand = 0; decke = welt.grenzen.y[1];
  for (let a = 0; a < welt.anzahl; a++) {
    const q = welt.liste[a], px = x - q.x, pz = z - q.z, lx = px * q.c - pz * q.s, lz = px * q.s + pz * q.c;
    const cx = klemme(lx, -q.hb, q.hb), cz = klemme(lz, -q.ht, q.ht);
    if ((lx - cx) ** 2 + (lz - cz) ** 2 >= R * R - 1e-7) continue;
    const o = oben(q, cx);
    if (o <= y + STUFE) { if (o > stand) stand = o; }
    else if (q.y0 >= y + H - .05 && q.y0 < decke) decke = q.y0;
  }
}

function schritt(welt, f, w, dt) {
  let vor = w.vor || 0, seit = w.seit || 0;
  const l = Math.hypot(vor, seit);
  if (l > 1) { vor /= l; seit /= l; }
  const tempo = w.zoom || w.langsam ? BEWEGUNG.zoom : w.sprint && vor > 0 ? BEWEGUNG.sprint : BEWEGUNG.gehen;
  if (vor < 0) vor *= BEWEGUNG.zurueck;
  const s = Math.sin(w.blick), c = Math.cos(w.blick);
  const zx = (-s * vor + c * seit) * tempo, zz = (-c * vor - s * seit) * tempo;
  const eingabe = l > 1e-3;
  const a = (f.amBoden ? (eingabe ? BEWEGUNG.anzug : BEWEGUNG.bremse) : eingabe ? BEWEGUNG.luft : 0) * dt;
  const ux = zx - f.vx, uz = zz - f.vz, u = Math.hypot(ux, uz);
  if (u <= a) { f.vx = zx; f.vz = zz; } else if (a > 0) { f.vx += ux / u * a; f.vz += uz / u * a; }

  if (w.springen && f.amBoden) { f.vy = BEWEGUNG.sprung; f.amBoden = false; }
  if (!f.amBoden) f.vy -= BEWEGUNG.schwerkraft * dt;

  const ax = f.x, az = f.z, g = welt.grenzen;
  f.x += f.vx * dt; f.z += f.vz * dt;
  welt._nah(f.x, f.z, R + .25);
  schiebe(welt, f);
  if (f.x < g.x[0] + R) { f.x = g.x[0] + R; if (f.vx < 0) f.vx = 0; } else if (f.x > g.x[1] - R) { f.x = g.x[1] - R; if (f.vx > 0) f.vx = 0; }
  if (f.z < g.z[0] + R) { f.z = g.z[0] + R; if (f.vz < 0) f.vz = 0; } else if (f.z > g.z[1] - R) { f.z = g.z[1] - R; if (f.vz > 0) f.vz = 0; }
  /* zu eng (Keil zwischen Wänden oder Kartenrand): stehen bleiben */
  if (klemmt(welt, f.x, f.y, f.z) && !klemmt(welt, ax, f.y, az)) { f.x = ax; f.z = az; f.vx = f.vz = 0; }

  raum(welt, f.x, f.z, f.y);
  if (stand > f.y && stand + H > decke) { f.x = ax; f.z = az; f.vx = f.vz = 0; raum(welt, ax, az, f.y); }   // Stufe ohne Kopffreiheit

  let y = f.y + f.vy * dt;
  if (f.vy > 0 && y + H > decke) { y = Math.max(f.y, decke - H); f.vy = 0; }
  if (y <= stand) { y = stand; if (f.vy <= 0) { f.vy = 0; f.amBoden = true; } else f.amBoden = false; }
  else if (f.amBoden && f.y - stand <= HAFT) { y = stand; f.vy = 0; }   // bergab am Boden bleiben
  else f.amBoden = false;
  f.y = y;
}

export function bewege(welt, f, w, dt) {
  const n = Math.max(1, Math.ceil(dt / TEIL - 1e-6));
  for (let i = 0; i < n; i++) schritt(welt, f, w, dt / n);
}

/* ---- Treffer ---- */
function kugel(ox, oy, oz, dx, dy, dz, r) {   // Mittelpunkt im Ursprung
  const b = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - r * r;
  if (c <= 0) return 0;
  const d = b * b - c;
  return d < 0 || b > 0 ? Infinity : -b - Math.sqrt(d);
}
function kapsel(ox, oy, oz, dx, dy, dz, a, b, r) {
  const A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r;
  if (A > 1e-9) {
    const d = B * B - A * C;
    if (d < 0) return Infinity;
    const t = (-B - Math.sqrt(d)) / A, y = oy + dy * t;
    if (t >= 0 && y >= a && y <= b) return t;
  } else if (C > 0) return Infinity;
  if (C <= 0 && oy >= a && oy <= b) return 0;
  return Math.min(kugel(ox, oy - a, oz, dx, dy, dz, r), kugel(ox, oy - b, oz, dx, dy, dz, r));
}

/* Die Halbkugeln an der Hüfte überlappen, damit dort nichts durchschlüpft; die Zone entscheidet die Höhe. */
export function trefferFigur(ox, oy, oz, dx, dy, dz, max, p) {
  const x = ox - p.x, y = oy - p.y, z = oz - p.z, { kopf, rumpf, beine } = FIGUR;
  const k = kugel(x, y - kopf.y, z, dx, dy, dz, kopf.r);
  const r = kapsel(x, y, z, dx, dy, dz, rumpf.von, rumpf.bis - rumpf.r, rumpf.r);
  const b = kapsel(x, y, z, dx, dy, dz, beine.von + beine.r, beine.bis, beine.r);
  const t = Math.min(k, r, b);
  if (!(t <= max)) return null;
  return { t, zone: t === k ? 'kopf' : y + dy * t < rumpf.von ? 'beine' : 'rumpf' };
}

/* ---- Granate ---- */
const KORN = .09, PRALL = .45, ROLL = 5;

/* Abprall an einer Fläche mit Normale n; true, wenn die Fläche trägt */
function prall(g, nx, ny, nz) {
  const vn = g.vx * nx + g.vy * ny + g.vz * nz;
  if (vn < 0) {
    const stark = vn < -1.2, k = stark ? 1 + PRALL : 1;
    g.vx -= k * vn * nx; g.vy -= k * vn * ny; g.vz -= k * vn * nz;
    if (stark) { g.vx *= .8; g.vy *= .9; g.vz *= .8; }
  }
  return ny > .7;
}

export function wurfBahn(welt, g, dt) {
  const weg = (Math.hypot(g.vx, g.vy, g.vz) + BEWEGUNG.schwerkraft * dt) * dt;
  const n = Math.max(1, Math.ceil(weg / .08)), h = dt / n;
  for (let i = 0; i < n; i++) {
    g.vy -= BEWEGUNG.schwerkraft * h;
    g.x += g.vx * h; g.y += g.vy * h; g.z += g.vz * h;
    let liegt = false;
    if (g.y < KORN) { g.y = KORN; liegt = prall(g, 0, 1, 0); }
    const { x: gx, z: gz } = welt.grenzen;   // auch hohe Würfe bleiben auf der Karte
    if (g.x < gx[0]) { g.x = gx[0]; prall(g, 1, 0, 0); } else if (g.x > gx[1]) { g.x = gx[1]; prall(g, -1, 0, 0); }
    if (g.z < gz[0]) { g.z = gz[0]; prall(g, 0, 0, 1); } else if (g.z > gz[1]) { g.z = gz[1]; prall(g, 0, 0, -1); }
    welt._nah(g.x, g.z, KORN);
    for (let a = 0; a < welt.anzahl; a++) {
      const q = welt.liste[a], px = g.x - q.x, pz = g.z - q.z, lx = px * q.c - pz * q.s, lz = px * q.s + pz * q.c;
      /* größter Abstand über alle Flächen = Fläche mit der kleinsten Eindringtiefe */
      let d = Math.abs(lx) - q.hb, ex = lx < 0 ? -1 : 1, ey = 0, ez = 0, e;
      if ((e = Math.abs(lz) - q.ht) > d) { d = e; ex = 0; ez = lz < 0 ? -1 : 1; }
      if (d >= KORN) continue;
      if ((e = q.y0 - g.y) > d) { d = e; ex = ez = 0; ey = -1; }
      if (q.rampe) {
        const m = q.h / (2 * q.hb), l = Math.hypot(m, 1);
        if ((e = (g.y - q.y0 - m * (lx + q.hb)) / l) > d) { d = e; ex = -m / l; ey = 1 / l; ez = 0; }
      }
      if ((e = g.y - q.y1) > d) { d = e; ex = ez = 0; ey = 1; }
      if (d >= KORN) continue;
      const nx = ex * q.c + ez * q.s, nz = -ex * q.s + ez * q.c, s = KORN - d;
      g.x += nx * s; g.y += ey * s; g.z += nz * s;
      if (prall(g, nx, ey, nz)) liegt = true;
    }
    if (liegt && Math.abs(g.vy) < 1) {
      const v = Math.hypot(g.vx, g.vz), k = v > ROLL * h ? 1 - ROLL * h / v : 0;
      g.vx *= k; g.vz *= k;
    }
  }
}
