/* ============================================================
   AI_HELPDESK // UI utilities: DOM helpers, toasts, drawer, charts
   ============================================================ */
"use strict";

window.HD = window.HD || {};

HD.ui = (function () {
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === "class") node.className = attrs[k];
      else if (k === "html") node.innerHTML = attrs[k];
      else if (k === "text") node.textContent = attrs[k];
      else if (k.startsWith("on") && typeof attrs[k] === "function") node.addEventListener(k.slice(2), attrs[k]);
      else node.setAttribute(k, attrs[k]);
    }
    if (children) {
      for (const c of [].concat(children)) {
        if (c == null) continue;
        node.append(c.nodeType ? c : document.createTextNode(c));
      }
    }
    return node;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  /* ---------- toasts ---------- */
  function toast(msg, kind) {
    const box = $("#toasts");
    const t = el("div", { class: "toast" + (kind ? " " + kind : ""), text: msg });
    box.append(t);
    setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .3s"; setTimeout(() => t.remove(), 350); }, 3200);
  }

  /* ---------- drawer ---------- */
  let drawerOpen = false;
  function openDrawer(html) {
    const mask = $("#drawer-mask"), drawer = $("#drawer");
    drawer.innerHTML = html;
    mask.classList.add("show");
    drawer.classList.add("show");
    drawerOpen = true;
  }
  function closeDrawer() {
    const mask = $("#drawer-mask"), drawer = $("#drawer");
    mask.classList.remove("show");
    drawer.classList.remove("show");
    drawerOpen = false;
  }
  function initDrawer() {
    $("#drawer-mask").addEventListener("click", closeDrawer);
  }

  /* ---------- time ---------- */
  function pad(n) { return String(n).padStart(2, "0"); }
  function now() {
    const d = new Date();
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  /* ---------- charts (pure SVG) ---------- */
  function lineChart(w, h, series, opts) {
    opts = opts || {};
    const padL = 34, padR = 10, padT = 14, padB = 24;
    const iw = w - padL - padR, ih = h - padT - padB;
    const all = series.flatMap(s => s.values);
    const max = Math.max.apply(null, all) * 1.15 || 1;
    const min = 0;
    const x = i => padL + (i / (series[0].values.length - 1)) * iw;
    const y = v => padT + ih - ((v - min) / (max - min)) * ih;
    let svg = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">`;
    // grid
    for (let g = 0; g <= 4; g++) {
      const gy = padT + (ih / 4) * g;
      const val = Math.round(max - (max / 4) * g);
      svg += `<line x1="${padL}" y1="${gy}" x2="${w - padR}" y2="${gy}" stroke="#1d2450" stroke-width="1" stroke-dasharray="3 4"/>`;
      svg += `<text x="${padL - 6}" y="${gy + 4}" fill="#46528a" font-size="9" text-anchor="end">${val}</text>`;
    }
    const colors = [opts.colors || ["#00f0ff", "#ff2bd6"]];
    series.forEach((s, si) => {
      const col = colors[0][si % colors[0].length];
      // area
      let dArea = `M ${x(0)} ${y(s.values[0])}`;
      for (let i = 1; i < s.values.length; i++) dArea += ` L ${x(i)} ${y(s.values[i])}`;
      dArea += ` L ${x(s.values.length - 1)} ${y(0)} L ${x(0)} ${y(0)} Z`;
      svg += `<path d="${dArea}" fill="${col}" opacity="0.08"/>`;
      // line
      let dLine = `M ${x(0)} ${y(s.values[0])}`;
      for (let i = 1; i < s.values.length; i++) dLine += ` L ${x(i)} ${y(s.values[i])}`;
      svg += `<path d="${dLine}" fill="none" stroke="${col}" stroke-width="2" style="filter:drop-shadow(0 0 4px ${col})"/>`;
      // dots
      s.values.forEach((v, i) => {
        svg += `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${col}"/>`;
        if (si === 0) svg += `<text x="${x(i)}" y="${h - 8}" fill="#46528a" font-size="9" text-anchor="middle">${s.labels[i]}</text>`;
      });
    });
    svg += `</svg>`;
    return svg;
  }

  function donutChart(size, data, opts) {
    opts = opts || {};
    const r = size / 2 - 8, cx = size / 2, cy = size / 2, sw = opts.stroke || 16;
    const total = data.reduce((a, b) => a + b.value, 0);
    const colors = ["#00f0ff", "#ff2bd6", "#8b5cf6", "#ffd60a", "#3dff9a", "#ff3b5c", "#6a7ab8"];
    let acc = -Math.PI / 2;
    let svg = `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">`;
    data.forEach((d, i) => {
      const frac = d.value / total;
      const a1 = acc, a2 = acc + frac * Math.PI * 2;
      const large = frac > 0.5 ? 1 : 0;
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
      svg += `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="${sw}" style="filter:drop-shadow(0 0 3px ${colors[i % colors.length]})"/>`;
      acc = a2;
    });
    svg += `<text x="${cx}" y="${cy - 4}" fill="#c9d6ff" font-size="20" font-weight="700" text-anchor="middle">${total}</text>`;
    svg += `<text x="${cx}" y="${cy + 14}" fill="#46528a" font-size="9" letter-spacing="2" text-anchor="middle">工单总数</text>`;
    svg += `</svg>`;
    return svg;
  }

  function barChart(w, h, items) {
    const padL = 8, padB = 22, padT = 10;
    const iw = w - padL, ih = h - padT - padB;
    const max = Math.max.apply(null, items.map(i => i.value)) * 1.2 || 1;
    const bw = iw / items.length;
    let svg = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">`;
    items.forEach((it, i) => {
      const bh = (it.value / max) * ih;
      const bx = padL + i * bw + bw * 0.18;
      const by = padT + ih - bh;
      const col = it.color || "#00f0ff";
      svg += `<rect x="${bx}" y="${by}" width="${bw * 0.64}" height="${bh}" fill="${col}" opacity="0.85" style="filter:drop-shadow(0 0 4px ${col})"/>`;
      svg += `<text x="${bx + bw * 0.32}" y="${by - 5}" fill="#c9d6ff" font-size="9" text-anchor="middle">${it.value}</text>`;
      svg += `<text x="${bx + bw * 0.32}" y="${h - 8}" fill="#46528a" font-size="9" text-anchor="middle">${it.label}</text>`;
    });
    svg += `</svg>`;
    return svg;
  }

  /* ---------- misc formatting ---------- */
  function priTag(p) { return `<span class="pri pri-${p}">${p}</span>`; }
  function stTag(s) { return `<span class="st st-${s}">${s}</span>`; }
  function timeAgo(t) { return t; } // keep raw for mock

  return { $, $$, el, esc, toast, openDrawer, closeDrawer, initDrawer, now, pad, lineChart, donutChart, barChart, priTag, stTag };
})();
