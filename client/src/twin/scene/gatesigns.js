// What is painted on the plates and on the road at the gate. Plain English, the
// colours used at Indian works: blue for what must be done, red for fire and
// speed, yellow for danger, green for first aid.
import { INK, text } from './boards';
import { cssOf } from './materials';

const fill = (c, W, H, col) => { c.fillStyle = cssOf(col); c.fillRect(0, 0, W, H); };
const rim = (c, W, H, col, k = 0.012) => { c.strokeStyle = cssOf(col); c.lineWidth = Math.max(2, W * k); c.strokeRect(W * 0.018, W * 0.018, W - W * 0.036, H - W * 0.036); };
/** The four things to wear, white on a blue disc. Drawn in a box from −1 to 1. */
const GEAR = {
  HELMET: (c) => { c.beginPath(); c.arc(0, 0.16, 0.5, Math.PI, 0); c.closePath(); c.fill(); c.fillRect(-0.66, 0.16, 1.32, 0.13); c.fillRect(-0.09, -0.46, 0.18, 0.2); },
  'SAFETY SHOES': (c) => { c.beginPath(); c.moveTo(-0.42, -0.5); c.lineTo(0.02, -0.5); c.lineTo(0.06, -0.06); c.quadraticCurveTo(0.6, 0.02, 0.62, 0.32); c.lineTo(-0.42, 0.32); c.closePath(); c.fill(); c.fillRect(-0.46, 0.38, 1.12, 0.12); },
  'REFLECTIVE JACKET': (c) => { c.beginPath(); c.moveTo(-0.44, -0.56); c.lineTo(-0.16, -0.62); c.lineTo(0, -0.24); c.lineTo(0.16, -0.62); c.lineTo(0.44, -0.56); c.lineTo(0.4, 0.6); c.lineTo(-0.4, 0.6); c.closePath(); c.fill(); c.fillStyle = cssOf(INK.blue); c.fillRect(-0.44, 0.02, 0.88, 0.1); c.fillRect(-0.44, 0.24, 0.88, 0.1); c.fillRect(-0.02, -0.2, 0.04, 0.8); },
  GOGGLES: (c) => { for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.31, 0, 0.26, 0.23, 0, 0, 7); c.fill(); } c.fillRect(-0.1, -0.06, 0.2, 0.1); c.fillRect(-0.7, -0.05, 0.16, 0.08); c.fillRect(0.54, -0.05, 0.16, 0.08); },
};
/** Board with a heading band and numbered lines. */
const list = (c, W, H, head, rows, o = {}) => { fill(c, W, H, o.bg || INK.white); c.fillStyle = cssOf(o.band || INK.red); const b = H * 0.2; c.fillRect(0, 0, W, b); text(c, head, W / 2, b * 0.54, b * 0.7, INK.white, { max: W * 0.94 }); const step = (H - b) / (rows.length + 0.3); rows.forEach((r, i) => { const y = b + step * (i + 0.66); if (o.num !== false) text(c, String(i + 1), W * 0.05, y, step * 0.66, o.fg || INK.black, { a: 'center' }); text(c, r, W * (o.num === false ? 0.05 : 0.1), y, step * 0.62, o.fg || INK.black, { a: 'left', w: 600, max: W * 0.87 }); }); rim(c, W, H, o.fg || INK.black, 0.008); };

/** Cells on the shared sheet of signs. */
export function cells(S) {
  const at = {};
  at.ppe = S.cell(2.4, 1.6, 300, (c, W, H) => { fill(c, W, H, INK.white); c.fillStyle = cssOf(INK.blue); c.fillRect(0, 0, W, H * 0.24); text(c, 'WEAR SAFETY GEAR BEYOND THIS POINT', W / 2, H * 0.128, H * 0.13, INK.white, { max: W * 0.94 }); Object.entries(GEAR).forEach(([k, fn], i) => { const x = W * (0.135 + i * 0.243); const r = W * 0.1; c.fillStyle = cssOf(INK.blue); c.beginPath(); c.arc(x, H * 0.53, r, 0, 7); c.fill(); c.save(); c.translate(x, H * 0.53); c.scale(r * 0.98, r * 0.98); c.fillStyle = cssOf(INK.white); fn(c); c.restore(); text(c, k, x, H * 0.86, H * 0.075, INK.black, { max: W * 0.225 }); }); rim(c, W, H, INK.blue, 0.008); });
  at.rules = S.cell(2.4, 1.6, 300, (c, W, H) => list(c, W, H, 'VEHICLE RULES', ['STOP AT THE LINE. SWITCH OFF THE ENGINE', 'SHOW ORDER SLIP AND DRIVING LICENCE', 'SPEED LIMIT INSIDE 20 km/h', 'DRIVER AND ONE HELPER ONLY', 'COVER THE LOAD BEFORE YOU LEAVE', 'NO SMOKING. NO PHONE WHILE DRIVING']));
  at.yard = S.cell(2.4, 1.6, 300, (c, W, H) => list(c, W, H, 'TRUCK HOLDING YARD', ['TAKE A TOKEN AT THE WINDOW', 'PARK IN THE ROW FOR YOUR LOAD', 'WAIT FOR YOUR NUMBER ON THE BOARD', 'KEEP THE WAY OUT CLEAR'], { band: INK.green, bg: INK.blue, fg: INK.white }));
  at.notice = S.cell(2.2, 1.2, 300, (c, W, H) => { fill(c, W, H, [30, 0.3, 0.4]); text(c, 'NOTICE BOARD', W / 2, H * 0.1, H * 0.12, INK.white); const R = [[0.05, 0.22, 0.2, 0.32], [0.28, 0.24, 0.18, 0.3], [0.49, 0.21, 0.22, 0.36], [0.74, 0.23, 0.2, 0.28], [0.06, 0.6, 0.17, 0.32], [0.27, 0.62, 0.24, 0.3], [0.55, 0.62, 0.17, 0.31], [0.76, 0.58, 0.19, 0.34]]; R.forEach(([x, y, w, h], i) => { c.fillStyle = cssOf([[44, 0.1, 0.92], [54, 0.6, 0.82], [44, 0.08, 0.9], [150, 0.25, 0.85]][i % 4]); c.fillRect(x * W, y * H, w * W, h * H); c.fillStyle = cssOf([220, 0.08, 0.32]); for (let k = 0; k < 7; k++) c.fillRect((x + 0.014) * W, (y + 0.05 + k * h * 0.115) * H, (w - 0.03 - (k % 3) * 0.02) * W, k ? 2 : 6); }); });
  at.wb2 = S.cell(2.4, 0.44, 200, (c, W, H) => { fill(c, W, H, INK.blue); text(c, '\u2190  WB-2  EMPTY WEIGHING', W / 2, H / 2 + 2, H * 0.62, INK.white, { max: W - 20 }); rim(c, W, H, INK.white, 0.006); });
  at.wb1 = S.cell(2.4, 0.44, 200, (c, W, H) => { fill(c, W, H, INK.blue); text(c, '\u2191  WB-1  RAW MATERIAL', W / 2, H / 2 + 2, H * 0.62, INK.white, { max: W - 20 }); rim(c, W, H, INK.white, 0.006); });
  at.seal = S.cell(2.4, 0.44, 200, (c, W, H) => { fill(c, W, H, INK.yellow); text(c, 'STOP  COVER AND SEAL CHECK', W / 2, H / 2 + 2, H * 0.58, INK.black, { max: W - 20 }); rim(c, W, H, INK.black, 0.006); });
  at.foot = S.cell(3.2, 0.3, 180, (c, W, H) => { fill(c, W, H, INK.blue); text(c, 'WAY IN ON FOOT', W / 2, H / 2 + 2, H * 0.7, INK.white); });
  at.bikes = S.cell(3.2, 0.3, 180, (c, W, H) => { fill(c, W, H, INK.blue); text(c, 'TWO WHEELER PARKING', W / 2, H / 2 + 2, H * 0.7, INK.white); });
  at.token = S.cell(1.6, 0.3, 200, (c, W, H) => { fill(c, W, H, INK.green); text(c, 'TOKEN', W / 2, H / 2 + 2, H * 0.74, INK.white); });
  at.toilet = S.cell(1.2, 0.26, 200, (c, W, H) => { fill(c, W, H, INK.blue); text(c, 'TOILET', W / 2, H / 2 + 2, H * 0.74, INK.white); });
  at.fire = S.cell(1.5, 0.22, 200, (c, W, H) => { fill(c, W, H, INK.white); text(c, 'FIRE POINT', W / 2, H / 2 + 1, H * 0.8, INK.red); });
  at.cam = S.cell(0.9, 0.5, 300, (c, W, H) => { fill(c, W, H, INK.white); text(c, 'CAMERA', W / 2, H * 0.26, H * 0.32, INK.blue); text(c, 'READS NUMBER PLATES ONLY', W / 2, H * 0.68, H * 0.2, INK.black, { max: W * 0.9 }); rim(c, W, H, INK.blue); });
  at.noentry = S.cell(3.7, 0.68, 150, (c, W, H) => { fill(c, W, H, INK.white); const r = H * 0.36; c.fillStyle = cssOf(INK.red); c.beginPath(); c.arc(H * 0.55, H / 2, r, 0, 7); c.fill(); c.fillStyle = cssOf(INK.white); c.fillRect(H * 0.55 - r * 0.72, H / 2 - r * 0.17, r * 1.44, r * 0.34); text(c, 'NO ENTRY', W * 0.6, H * 0.36, H * 0.46, INK.red, { max: W * 0.7 }); text(c, 'WAY OUT ONLY', W * 0.6, H * 0.76, H * 0.28, INK.black, { max: W * 0.7 }); rim(c, W, H, INK.red, 0.006); });
  at.aid = S.cell(0.3, 0.3, 300, (c, W, H) => { fill(c, W, H, INK.green); c.fillStyle = cssOf(INK.white); c.fillRect(W * 0.4, H * 0.16, W * 0.2, H * 0.68); c.fillRect(W * 0.16, H * 0.4, W * 0.68, H * 0.2); });
  at.hazard = S.cell(0.3, 0.9, 160, (c, W, H) => { fill(c, W, H, INK.yellow); c.fillStyle = cssOf(INK.black); for (let i = -2; i < 9; i += 2) { const y = (i * H) / 7.6; const t = H / 7.6; c.beginPath(); c.moveTo(0, y + t * 1.4); c.lineTo(W, y); c.lineTo(W, y + t); c.lineTo(0, y + t * 2.4); c.closePath(); c.fill(); } });
  at.speed = S.cell(0.6, 0.6, 300, (c, W) => { c.fillStyle = cssOf(INK.white); c.fillRect(0, 0, W, W); c.strokeStyle = cssOf(INK.red); c.lineWidth = W * 0.13; c.beginPath(); c.arc(W / 2, W / 2, W * 0.42, 0, 7); c.stroke(); text(c, '20', W / 2, W * 0.53, W * 0.5, INK.black); });
  return at;
}
/** Markings on the road. The sheet has worn edges of its own (Paint in boards.js). */
export function paint(P) {
  const W1 = [44, 0.06, 0.8]; const at = {}; const solid = (w, h, px, col = W1) => P.cell(w, h, px, (c, W, H) => fill(c, W, H, col));
  at.bar = solid(4.4, 0.4, 24); at.edge = solid(0.12, 3, 40); at.dash = solid(3, 0.15, 40); at.walk = solid(1.3, 3, 24, [150, 0.45, 0.3]);
  at.arrow = P.cell(0.9, 2.7, 70, (c, W, H) => { c.fillStyle = cssOf(W1); c.fillRect(W * 0.39, H * 0.4, W * 0.22, H * 0.6); c.beginPath(); c.moveTo(W * 0.5, 0); c.lineTo(W, H * 0.42); c.lineTo(0, H * 0.42); c.closePath(); c.fill(); });
  at.zebra = P.cell(4.9, 2.1, 40, (c, W, H) => { c.fillStyle = cssOf(W1); for (let i = 0; i < 5; i++) c.fillRect((i + 0.02) * (W / 4.9), 0, (W / 4.9) * 0.52, H); });
  for (const [k, s] of [['stop', 'STOP'], ['l1', 'LANE 1'], ['l2', 'LANE 2'], ['l3', 'LANE 3'], ['bag', 'BAG'], ['bulk', 'BULK']]) { const w = k === 'stop' ? 2.2 : 3.2; const h = k === 'stop' ? 1.1 : 0.9; at[k] = P.cell(w, h, 60, (c, W, H) => text(c, s, W / 2, H * 0.55, H * 1.12, W1, { max: W * 0.98 })); }
  for (let i = 1; i <= 8; i++) at[i] = P.cell(1, 1.4, 60, (c, W, H) => text(c, String(i), W / 2, H * 0.55, H * 1.2, W1)); return at;
}
