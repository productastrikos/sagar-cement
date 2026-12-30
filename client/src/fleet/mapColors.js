// The map draws on a canvas, so it cannot read CSS variables. This turns a theme token (a CSS colour such as "var(--app-accent)") into the
// plain colour the browser resolves it to right now, in the current light or dark theme. Nothing here is a colour of its own.

let canvas = null;

export function resolveColor(css) {
  try {
    const el = document.createElement('span');
    el.style.cssText = `position:absolute;visibility:hidden;color:${css}`;
    document.body.appendChild(el);
    const c = getComputedStyle(el).color;
    document.body.removeChild(el);
    canvas = canvas || document.createElement('canvas');
    canvas.width = 1; canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = c; // the canvas understands every colour syntax the page can (rgb, hsl, color-mix results) and hands back plain RGBA
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
  } catch { return css; }
}

/** The colours the map uses, from the theme tokens (see the --tm-* variables in fleet.css). */
export function mapColors() {
  const c = (v) => resolveColor(`var(${v})`);
  return {
    lane: c('--tm-lane'), laneIdle: c('--tm-lane-idle'), select: c('--tm-select'), ink: c('--app-text'), halo: c('--app-bg-elevated'), muted: c('--app-text-muted'),
    on_time: c('--tm-on_time'), at_risk: c('--tm-at_risk'), late: c('--tm-late'), returning: c('--tm-returning'), delivered: c('--tm-delivered'), plant: c('--app-success'),
  };
}
