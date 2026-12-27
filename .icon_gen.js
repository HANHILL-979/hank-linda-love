(() => {
  function roundRect(x, px, py, w, h, r) {
    x.beginPath();
    x.moveTo(px + r, py);
    x.arcTo(px + w, py, px + w, py + h, r);
    x.arcTo(px + w, py + h, px, py + h, r);
    x.arcTo(px, py + h, px, py, r);
    x.arcTo(px, py, px + w, py, r);
    x.closePath();
  }
  function make(S, maskable) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#6EF08C');
    g.addColorStop(1, '#10B84A');
    if (maskable) { x.fillStyle = g; x.fillRect(0, 0, S, S); }
    else { roundRect(x, 0, 0, S, S, S * 0.225); x.fillStyle = g; x.fill(); }
    const k = maskable ? 0.60 : 0.80;
    const bw = S * k, bh = bw * 0.72, bx = (S - bw) / 2, by = (S - bh) / 2 - S * 0.015;
    roundRect(x, bx, by, bw, bh, bh * 0.48);
    x.fillStyle = '#fff';
    x.fill();
    x.beginPath();
    x.moveTo(bx + bw * 0.12, by + bh * 0.80);
    x.quadraticCurveTo(bx + bw * 0.02, by + bh * 1.20, bx - bw * 0.05, by + bh * 1.14);
    x.quadraticCurveTo(bx + bw * 0.10, by + bh * 1.04, bx + bw * 0.26, by + bh * 0.96);
    x.closePath();
    x.fill();
    return c.toDataURL('image/png');
  }
  window.__icons = {
    '192': make(192, false),
    '512': make(512, false),
    'maskable': make(512, true),
    'apple': make(180, false)
  };
  return JSON.stringify(Object.fromEntries(Object.entries(window.__icons).map(([k, v]) => [k, v.length])));
})()
