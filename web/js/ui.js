// Tiny UI toolkit: safe HTML templating, time formatting, charts in plain SVG, toasts and drawers.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const IST = 5.5 * 3600000;
export function fmtTime(ts) { const d = new Date(ts + IST); return d.toISOString().slice(11, 16); }
export function fmtDate(ts) { const d = new Date(ts + IST); return d.toUTCString().slice(5, 11); }
export function fmtDateTime(ts) { return `${fmtDate(ts)}, ${fmtTime(ts)}`; }
export function rel(ts, now) {
  const m = Math.round((ts - now) / 60000);
  const a = Math.abs(m);
  const s = a < 60 ? `${a} min` : a < 48 * 60 ? `${Math.round(a / 60)} h` : `${Math.round(a / 1440)} d`;
  return m >= 0 ? `in ${s}` : `${s} late`;
}
export function ago(ts, now) { const m = Math.round((now - ts) / 60000); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; }

export const TIER_LABEL = { GREEN: 'Coping', AMBER: 'Watch', RED: 'Needs care', CRISIS: 'Safety now' };
export const chip = (tier, label) => `<span class="chip t-${tier}">${esc(label || TIER_LABEL[tier] || tier)}</span>`;
export const ROLE_LABEL = { asha: 'ASHA', anm: 'ANM', counsellor: 'Counsellor', mo: 'Medical Officer', block_mo: 'Block MO' };

export function toast(msg, ms = 3200) {
  const t = el(`<div class="toast">${msg}</div>`);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

export function drawer(html) {
  closeDrawer();
  const scrim = el('<div class="scrim" data-drawer></div>');
  const d = el(`<aside class="drawer" data-drawer>${html}</aside>`);
  scrim.onclick = closeDrawer;
  document.body.append(scrim, d);
  return d;
}
export function closeDrawer() { $$('[data-drawer]').forEach((x) => x.remove()); }

/** Line chart with optional horizontal bands (e.g. screen-score cut-offs). */
export function lineChart(points, { w = 520, h = 170, min = 0, max = 30, bands = [], color = '#0F5E6E', labels = [] } = {}) {
  if (!points.length) return '<div class="empty small">No data yet</div>';
  const px = (i) => 34 + (i * (w - 50)) / Math.max(1, points.length - 1);
  const py = (v) => h - 22 - ((v - min) * (h - 36)) / (max - min);
  const bandSvg = bands.map((b) => `<rect x="34" y="${py(b.to)}" width="${w - 50}" height="${py(b.from) - py(b.to)}" fill="${b.color}" opacity=".5"/><text x="${w - 14}" y="${py(b.to) + 11}" text-anchor="end" font-size="9.5" fill="#6A7680">${esc(b.label || '')}</text>`).join('');
  const path = points.map((v, i) => `${i ? 'L' : 'M'}${px(i)},${py(v)}`).join(' ');
  const dots = points.map((v, i) => `<circle cx="${px(i)}" cy="${py(v)}" r="4" fill="#fff" stroke="${color}" stroke-width="2"/><text x="${px(i)}" y="${py(v) - 9}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#13202A">${v}</text>`).join('');
  const xl = labels.map((l, i) => `<text x="${px(i)}" y="${h - 5}" text-anchor="middle" font-size="9.5" fill="#6A7680">${esc(l)}</text>`).join('');
  const yl = [min, Math.round((min + max) / 2), max].map((v) => `<text x="26" y="${py(v) + 3}" text-anchor="end" font-size="9.5" fill="#6A7680">${v}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" class="spark">${bandSvg}${yl}<path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>${dots}${xl}</svg>`;
}

/** Pitch track sparkline (nulls = unvoiced). */
export function pitchSpark(track = [], { w = 300, h = 60, color = '#D4456C' } = {}) {
  const vals = track.filter((v) => v != null);
  if (vals.length < 3) return '<div class="small muted">No voiced audio</div>';
  const lo = Math.min(...vals) - 10, hi = Math.max(...vals) + 10;
  let d = '', pen = false;
  track.forEach((v, i) => {
    if (v == null) { pen = false; return; }
    const x = (i / (track.length - 1)) * w, y = h - ((v - lo) / (hi - lo)) * h;
    d += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `; pen = true;
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" class="spark"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
}

export function barsH(items, { max = null, color = '#0F5E6E', fmt = (v) => v } = {}) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return items.map((i) => `<div style="display:grid;grid-template-columns:130px 1fr 54px;gap:10px;align-items:center;margin:6px 0;font-size:12.5px"><span>${esc(i.label)}</span><div style="background:#F0EBE3;border-radius:6px;height:12px;overflow:hidden"><div style="width:${(100 * i.value) / m}%;height:100%;background:${i.color || color};border-radius:6px"></div></div><b style="text-align:right">${fmt(i.value)}</b></div>`).join('');
}

export function columns(series, { w = 520, h = 150, colors = ['#0F5E6E', '#D4456C'], labels = [] } = {}) {
  const n = series[0].length;
  const max = Math.max(1, ...series.flat());
  const bw = (w - 40) / n;
  let out = '';
  for (let i = 0; i < n; i++) {
    series.forEach((s, k) => {
      const bh = (s[i] / max) * (h - 30);
      const x = 30 + i * bw + k * (bw / (series.length + 0.6)) + 4;
      out += `<rect x="${x}" y="${h - 18 - bh}" width="${bw / (series.length + 0.6)}" height="${bh}" rx="3" fill="${colors[k]}"/>`;
    });
    out += `<text x="${30 + i * bw + bw / 2}" y="${h - 4}" text-anchor="middle" font-size="9.5" fill="#6A7680">${esc(labels[i] ?? '')}</text>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">${out}</svg>`;
}

export const ICONS = {
  story: '<path d="M4 5h16M4 10h16M4 15h10" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  call: '<path d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1z" fill="currentColor"/>',
  asha: '<circle cx="12" cy="7" r="3.2" fill="currentColor"/><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6" fill="currentColor"/>',
  clinic: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" fill="currentColor"/>',
  district: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  lab: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 006.2 21h11.6a2 2 0 001.7-2.5L14 9V3" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
  privacy: '<path d="M12 2l8 4v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10V6z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 12l2 2 4-4" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  audit: '<rect x="3" y="4" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="14" y="13" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M10 7.5h3a2 2 0 012 2V13" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  about: '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
export const icon = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ''}</svg>`;
