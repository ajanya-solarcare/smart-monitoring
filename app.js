const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTH_LONG = {
  Jan: "January", Feb: "February", Mar: "March", Apr: "April", May: "May", Jun: "June",
  Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December",
};

const state = {
  data: null,
  portal: "all",
  status: "all",
  q: "",
  sortKey: "decYield",
  sortDir: "desc",
  trendSite: "rhythm event gallery",
};

function months() {
  return (state.data && Array.isArray(state.data.months) && state.data.months.length)
    ? state.data.months
    : MONTHS;
}

function periodMeta() {
  const snap = (state.data && state.data.snapshot) || "";
  const match = snap.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/);
  const monthToken = match ? match[2] : "Dec";
  const monthShort = monthToken.slice(0, 3);
  const year = match ? match[3] : String(new Date().getFullYear());
  return {
    snapshot: snap,
    monthShort,
    monthLong: MONTH_LONG[monthShort] || monthToken,
    year,
    monthKey: monthShort.toLowerCase() + "_" + year + "_kwh",
    monthlyKey: "monthly_" + year + "_kwh",
  };
}

function monthKwh(site) {
  const key = periodMeta().monthKey;
  if (site[key] != null) return site[key];
  if (site.dec_2026_kwh != null) return site.dec_2026_kwh;
  return null;
}

function monthlyMap(site) {
  const key = periodMeta().monthlyKey;
  return site[key] || site.monthly_2026_kwh || {};
}

function fmt(n, d = 1) {
  if (n == null || Number.isNaN(n)) return "—";
  return Number(n).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
}
function fmtInt(n) {
  return Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}
function yieldOf(kwh, kwp) {
  if (kwh == null || !kwp) return null;
  return kwh / kwp;
}
function enrich(site) {
  const periodKwh = monthKwh(site);
  const decYield = yieldOf(periodKwh, site.capacity_kwp);
  const loadFactor = site.capacity_kwp ? (site.current_power_kw / site.capacity_kwp) * 100 : 0;
  const monthly = monthlyMap(site);
  const monthlyYield = {};
  for (const m of months()) {
    const v = monthly[m];
    monthlyYield[m] = v == null ? null : yieldOf(v, site.capacity_kwp);
  }
  return { ...site, periodKwh, dec_2026_kwh: periodKwh, decYield, loadFactor, monthlyYield };
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function filteredSites() {
  const q = state.q.trim().toLowerCase();
  let rows = state.data.sites.filter((s) => {
    if (state.portal !== "all" && s.portal_group !== state.portal) return false;
    if (state.status !== "all" && s.status !== state.status) return false;
    if (q) {
      const hay = (s.plant_name + " " + s.location + " " + (s.platform || "")).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const dir = state.sortDir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const av = a[state.sortKey];
    const bv = b[state.sortKey];
    if (typeof av === "string") return av.localeCompare(bv) * dir;
    return ((av ?? -Infinity) - (bv ?? -Infinity)) * dir;
  });
  return rows;
}

function benchmark() {
  return state.data.sites.find((s) => s.plant_name === state.data.benchmark_site);
}

function renderHeader() {
  const sites = state.data.sites;
  const cap = sites.reduce((a, s) => a + s.capacity_kwp, 0);
  const org = state.data.organization || "Solar Care";
  const period = periodMeta();
  if (state.data.title) {
    document.title = state.data.title;
    document.getElementById("pageTitle").textContent = state.data.title;
  }
  document.getElementById("eyebrow").textContent = org + " · Commercial Operations";
  document.getElementById("subtitle").textContent =
    org + " · " + sites.length + " High-kW Sites (" + fmt(cap, 0) + " kWp) · Snapshot: " + period.snapshot;
  document.getElementById("actionsLead").textContent =
    "Offline plants and efficiency anomalies from the " + period.snapshot + " snapshot.";
  document.getElementById("tableLead").textContent =
    period.monthLong + " figures are month-to-date through the snapshot. Specific yield is kWh per installed kWp.";
  document.getElementById("monthKwhHead").textContent = period.monthShort + " kWh";
  document.getElementById("monthYieldHead").textContent = period.monthShort + " kWh/kWp";
  document.getElementById("sortMonthOpt").textContent = period.monthShort + " kWh";
  document.getElementById("sortYieldOpt").textContent = period.monthShort + " kWh/kWp";
  const benchName = state.data.benchmark_site || "benchmark";
  document.getElementById("rankTitle").textContent = period.monthShort + " " + period.year + " specific yield ranking";
  document.getElementById("rankLead").textContent =
    "kWh/kWp, month-to-date. Dashed line is the fleet benchmark, " + benchName + ".";
  document.getElementById("rankChart").setAttribute("aria-label", period.monthLong + " " + period.year + " specific yield ranking");
  document.getElementById("trendTitle").textContent = period.year + " monthly specific yield trend";
  document.getElementById("trendLead").textContent = "Compare any site with " + benchName + " (dashed benchmark).";
  document.getElementById("trendChart").setAttribute("aria-label", period.year + " monthly specific yield trend");
  document.getElementById("scatterTitle").textContent = "Capacity vs " + period.monthShort + " " + period.year + " specific yield";
  document.getElementById("scatterChart").setAttribute("aria-label", "Capacity versus " + period.monthLong + " specific yield");
  document.getElementById("heatTitle").textContent = "Fleet-wide " + period.year + " monthly specific yield";
}

function renderKpis() {
  const sites = state.data.sites;
  const cap = sites.reduce((a, s) => a + s.capacity_kwp, 0);
  const online = sites.filter((s) => s.status === "Online");
  const offline = sites.filter((s) => s.status !== "Online");
  const offCap = offline.reduce((a, s) => a + s.capacity_kwp, 0);
  const period = periodMeta();
  const dec = sites.reduce((a, s) => a + (s.periodKwh || 0), 0);
  const today = sites.reduce((a, s) => a + s.today_kwh, 0);
  const live = sites.reduce((a, s) => a + s.current_power_kw, 0);
  const b = benchmark();
  const cards = [
    { label: "Total capacity", value: fmt(cap, 0) + " kWp", hint: sites.length + " high-kW commercial sites", cls: "" },
    { label: "Online sites", value: online.length + " / " + sites.length, hint: fmt(offCap, 0) + " kWp offline · " + (offline.map((s) => s.plant_name).join(", ") || "none"), cls: "warn" },
    { label: period.monthShort + " " + period.year + " fleet output", value: fmt(dec / 1000, 2) + " MWh", hint: fmt(dec, 1) + " kWh month-to-date", cls: "" },
    { label: "Today's output", value: fmt(today, 1) + " kWh", hint: "Live " + fmt(live, 2) + " kW · through " + period.snapshot, cls: "" },
    { label: "Fleet benchmark", value: fmt(b.decYield, 1) + " kWh/kWp", hint: b.plant_name + " · " + period.monthShort + " " + period.year + " specific yield", cls: "good" },
  ];
  document.getElementById("kpis").innerHTML = cards.map((c) =>
    '<article class="kpi ' + c.cls + '"><div class="label">' + esc(c.label) + '</div><div class="value">' + esc(c.value) + '</div><div class="hint">' + esc(c.hint) + "</div></article>"
  ).join("");
  document.getElementById("statusBadge").textContent = online.length + " online · " + offline.length + " offline";
}

function yearlyDrop(site) {
  const yearly = site.yearly_comparison_kwh;
  if (!yearly) return null;
  const years = Object.keys(yearly).map(Number).filter((y) => yearly[y] != null).sort((a, b) => a - b);
  if (years.length < 2) return null;
  const current = years[years.length - 1];
  const prev = years[years.length - 2];
  const drop = yearly[prev] ? Math.round((1 - yearly[current] / yearly[prev]) * 100) : null;
  if (drop == null || drop < 20) return null;
  return { current, prev, drop, currentKwh: yearly[current], prevKwh: yearly[prev] };
}

function historicalDip(site) {
  const monthly = monthlyMap(site);
  const period = periodMeta();
  const producingAll = months()
    .map((m) => ({ month: m, kwh: monthly[m] }))
    .filter((row) => row.kwh != null);
  const firstMonth = producingAll.length ? producingAll[0].month : null;
  const producing = producingAll.filter((row) => row.month !== period.monthShort && row.month !== firstMonth);
  if (producing.length < 3) return null;
  const values = producing.map((row) => row.kwh).sort((a, b) => a - b);
  const median = values[Math.floor(values.length / 2)];
  if (!median) return null;
  const dips = producing.filter((row) => row.kwh < median * 0.4);
  if (!dips.length) return null;
  return { dips, median };
}

function twinGroups(sites) {
  const groups = {};
  for (const site of sites) {
    const key = [site.capacity_kwp, site.location, site.installed_date, site.inverter_model || ""].join("|");
    (groups[key] || (groups[key] = [])).push(site);
  }
  return Object.values(groups).filter((group) => group.length >= 2);
}

function renderActions() {
  const bench = benchmark();
  const period = periodMeta();
  const sites = state.data.sites;
  const items = [];
  const covered = new Set();

  for (const site of sites.filter((s) => s.status !== "Online")) {
    covered.add(site.plant_name);
    items.push({
      level: "critical",
      tag: "Offline · critical",
      title: site.plant_name + " · " + fmt(site.capacity_kwp, 0) + " kWp",
      body: (site.fault_summary || "Offline.") + " Today " + fmt(site.today_kwh, 1) + " kWh. " +
        period.monthLong + " specific yield is " + fmt(site.decYield, 1) + " kWh/kWp.",
    });
  }

  for (const site of sites) {
    if (covered.has(site.plant_name)) continue;
    const drop = yearlyDrop(site);
    const lowYield = bench && site.decYield != null && site.decYield < bench.decYield * 0.7;
    if (!drop && !lowYield) continue;
    covered.add(site.plant_name);
    const gap = bench && site.decYield != null ? Math.round((1 - site.decYield / bench.decYield) * 100) : null;
    let body = (site.fault_summary ? site.fault_summary + " " : "") +
      period.monthLong + " specific yield is " + fmt(site.decYield, 1) + " kWh/kWp";
    if (gap != null) body += ", " + gap + "% below the " + bench.plant_name + " benchmark of " + fmt(bench.decYield, 1) + " kWh/kWp";
    body += ".";
    if (drop) {
      body += " " + drop.current + " output is about " + drop.drop + "% below " + drop.prev +
        " (" + fmtInt(drop.currentKwh) + " kWh vs " + fmtInt(drop.prevKwh) + " kWh).";
    }
    if (site.unread_faults) body += " " + fmtInt(site.unread_faults) + " unread faults.";
    items.push({
      level: "watch",
      tag: drop ? "Yearly shortfall" : (site.unread_faults ? "Low efficiency · faults" : "Low efficiency"),
      title: site.plant_name + " · " + fmt(site.capacity_kwp, 0) + " kWp",
      body,
    });
  }

  for (const group of twinGroups(sites)) {
    const ranked = [...group].sort((a, b) => (a.decYield ?? Infinity) - (b.decYield ?? Infinity));
    const low = ranked[0];
    const high = ranked[ranked.length - 1];
    if (!low.decYield || !high.decYield) continue;
    const twinGap = Math.round((1 - low.decYield / high.decYield) * 100);
    if (twinGap < 10) continue;
    items.push({
      level: "watch",
      tag: "Twin-site gap",
      title: low.plant_name + " vs " + high.plant_name + " · " + fmt(low.capacity_kwp, 0) + " kWp twins",
      body: "About a " + twinGap + "% gap in " + period.monthLong + " specific yield: " +
        fmt(low.decYield, 1) + " vs " + fmt(high.decYield, 1) + " kWh/kWp. " + (low.fault_summary || ""),
    });
  }

  for (const site of sites) {
    if (site.status !== "Online") continue;
    const dip = historicalDip(site);
    const summary = site.fault_summary || "";
    const mentionsDip = /dip/i.test(summary);
    if (!dip && !mentionsDip) continue;
    const dipText = dip
      ? dip.dips.map((row) => row.month + " " + period.year + " (" + fmt(row.kwh, 1) + " kWh)").join(", ")
      : "";
    items.push({
      level: "watch",
      tag: "Historical dip",
      title: site.plant_name + " · " + fmt(site.capacity_kwp, 0) + " kWp",
      body: (summary ? summary + " " : "") +
        (dipText ? "Low producing months: " + dipText + ". " : "") +
        period.monthLong + " specific yield is " + fmt(site.decYield, 1) + " kWh/kWp.",
    });
  }

  for (const site of sites) {
    if (covered.has(site.plant_name)) continue;
    const summary = site.fault_summary || "";
    if (!/^new:/i.test(summary.trim()) && !(site.unread_faults > 0 && /new:/i.test(summary))) continue;
    covered.add(site.plant_name);
    items.push({
      level: "watch",
      tag: "New faults",
      title: site.plant_name + " · " + fmt(site.capacity_kwp, 0) + " kWp",
      body: summary + (site.unread_faults ? " " + fmtInt(site.unread_faults) + " unread faults." : ""),
    });
  }

  document.getElementById("actions").innerHTML = items.length
    ? items.map((it) =>
      '<article class="action ' + it.level + '"><div class="meta">' + esc(it.tag) + "</div><h3>" + esc(it.title) + "</h3><p>" + esc(it.body) + "</p></article>"
    ).join("")
    : '<p class="footnote">No offline plants or efficiency anomalies in the ' + esc(period.snapshot) + " snapshot.</p>";
}

function yieldClass(y, bench) {
  if (y == null) return "";
  if (y < bench * 0.7) return "yield-low";
  if (y < bench * 0.9) return "yield-mid";
  return "yield-ok";
}

function renderTable() {
  const rows = filteredSites();
  const bench = benchmark().decYield;
  const tb = document.querySelector("#siteTable tbody");
  tb.innerHTML = rows.map((s) => {
    const st = s.status === "Online" ? "on" : "off";
    return "<tr>" +
      "<td><strong>" + esc(s.plant_name) + "</strong></td>" +
      "<td>" + esc(s.portal) + "</td>" +
      "<td>" + esc(s.location) + "</td>" +
      '<td class="num">' + fmt(s.capacity_kwp, 0) + "</td>" +
      '<td><span class="pill ' + st + '">' + esc(s.status) + "</span></td>" +
      '<td class="num">' + fmt(s.periodKwh, 1) + "</td>" +
      '<td class="num ' + yieldClass(s.decYield, bench) + '">' + fmt(s.decYield, 1) + "</td>" +
      '<td class="num">' + fmt(s.today_kwh, 1) + "</td>" +
      '<td class="num">' + fmt(s.current_power_kw, 1) + "</td>" +
      '<td class="num">' + fmt(s.loadFactor, 1) + "%</td>" +
      '<td class="num">' + fmtInt(s.unread_faults) + "</td>" +
      "<td>" + esc(s.last_update) + "</td>" +
      "</tr>";
  }).join("") || '<tr><td colspan="12">No sites match these filters.</td></tr>';
  document.getElementById("rowCount").textContent = rows.length + " of " + state.data.sites.length + " sites shown";
  document.querySelectorAll("#siteTable th").forEach((th) => {
    th.classList.toggle("sorted", th.dataset.sort === state.sortKey);
  });
}

function svgEl(name, attrs, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
}

function renderRank() {
  const host = document.getElementById("rankChart");
  const rows = [...filteredSites()].sort((a, b) => b.decYield - a.decYield);
  const bench = benchmark().decYield;
  const W = 640, rowH = 34, top = 28, left = 168, right = 64, bottom = 28;
  const H = top + Math.max(rows.length, 1) * rowH + bottom;
  const maxY = Math.max(140, bench * 1.15, ...rows.map((r) => r.decYield || 0));
  const plotW = W - left - right;
  const x = (v) => left + (v / maxY) * plotW;
  const svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img" });
  svg.appendChild(svgEl("line", { x1: x(bench), y1: top - 8, x2: x(bench), y2: H - bottom + 4, stroke: "#b86a00", "stroke-width": 1.6, "stroke-dasharray": "5 4" }));
  svg.appendChild(svgEl("text", { x: x(bench), y: 16, "text-anchor": "middle", fill: "#b86a00", "font-size": 11, "font-weight": 700 }, "Benchmark " + fmt(bench, 1)));
  rows.forEach((s, i) => {
    const y = top + i * rowH;
    const offline = s.status !== "Online";
    const color = offline ? "#b42318" : (s.plant_name === state.data.benchmark_site ? "#0d7a52" : (s.decYield < bench * 0.7 ? "#c2413b" : "#1d5fbf"));
    svg.appendChild(svgEl("text", { x: left - 8, y: y + 18, "text-anchor": "end", fill: "#142433", "font-size": 12 }, s.plant_name));
    const bw = Math.max(2, x(s.decYield) - left);
    svg.appendChild(svgEl("rect", { x: left, y: y + 6, width: bw, height: 18, rx: 4, fill: color, opacity: offline ? 0.75 : 0.92 }));
    svg.appendChild(svgEl("text", { x: x(s.decYield) + 6, y: y + 19, fill: "#142433", "font-size": 12, "font-weight": 700 }, fmt(s.decYield, 1)));
  });
  if (!rows.length) svg.appendChild(svgEl("text", { x: W / 2, y: H / 2, "text-anchor": "middle", fill: "#5d6d7e", "font-size": 13 }, "No sites match these filters."));
  host.innerHTML = "";
  host.appendChild(svg);
  const legend = document.createElement("div");
  legend.className = "legend";
  legend.innerHTML = '<span><i class="swatch" style="background:#1d5fbf"></i>Online</span><span><i class="swatch" style="background:#0d7a52"></i>Benchmark site</span><span><i class="swatch" style="background:#b42318"></i>Offline or well below benchmark</span>';
  host.appendChild(legend);
}

function linePath(points) {
  let d = "";
  let pen = false;
  for (const p of points) {
    if (p == null) { pen = false; continue; }
    d += (pen ? " L " : " M ") + p.x + " " + p.y;
    pen = true;
  }
  return d.trim();
}

function renderTrend() {
  const host = document.getElementById("trendChart");
  const sel = state.data.sites.find((s) => s.plant_name === state.trendSite) || state.data.sites[0];
  const bench = benchmark();
  const W = 640, H = 320, left = 48, right = 18, top = 18, bottom = 42;
  const plotW = W - left - right, plotH = H - top - bottom;
  const vals = [];
  const monthList = months();
  for (const m of monthList) {
    if (sel.monthlyYield[m] != null) vals.push(sel.monthlyYield[m]);
    if (bench.monthlyYield[m] != null) vals.push(bench.monthlyYield[m]);
  }
  const maxY = Math.max(160, ...vals) * 1.08;
  const x = (i) => left + (i / Math.max(monthList.length - 1, 1)) * plotW;
  const y = (v) => top + plotH - (v / maxY) * plotH;
  const svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H });
  for (let t = 0; t <= 4; t++) {
    const v = (maxY / 4) * t;
    const yy = y(v);
    svg.appendChild(svgEl("line", { x1: left, y1: yy, x2: W - right, y2: yy, stroke: "#e6edf2", "stroke-width": 1 }));
    svg.appendChild(svgEl("text", { x: left - 6, y: yy + 4, "text-anchor": "end", fill: "#5d6d7e", "font-size": 11 }, fmt(v, 0)));
  }
  monthList.forEach((m, i) => {
    svg.appendChild(svgEl("text", { x: x(i), y: H - 16, "text-anchor": "middle", fill: "#5d6d7e", "font-size": 11 }, m));
  });
  const ptsB = monthList.map((m, i) => bench.monthlyYield[m] == null ? null : { x: x(i), y: y(bench.monthlyYield[m]), v: bench.monthlyYield[m] });
  const ptsS = monthList.map((m, i) => sel.monthlyYield[m] == null ? null : { x: x(i), y: y(sel.monthlyYield[m]), v: sel.monthlyYield[m] });
  svg.appendChild(svgEl("path", { d: linePath(ptsB), fill: "none", stroke: "#b86a00", "stroke-width": 2.2, "stroke-dasharray": "6 4" }));
  svg.appendChild(svgEl("path", { d: linePath(ptsS), fill: "none", stroke: "#1d5fbf", "stroke-width": 2.6 }));
  ptsB.forEach((p) => { if (p) svg.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: 3, fill: "#b86a00" })); });
  ptsS.forEach((p) => {
    if (!p) return;
    const c = svgEl("circle", { cx: p.x, cy: p.y, r: 4, fill: "#1d5fbf" });
    c.appendChild(svgEl("title", {}, sel.plant_name + ": " + fmt(p.v, 1) + " kWh/kWp"));
    svg.appendChild(c);
  });
  host.innerHTML = "";
  host.appendChild(svg);
  const legend = document.createElement("div");
  legend.className = "legend";
  legend.innerHTML = '<span><i class="swatch" style="background:#1d5fbf"></i>' + esc(sel.plant_name) + '</span><span><i class="swatch" style="background:#b86a00"></i>' + esc(state.data.benchmark_site) + " benchmark (dashed)</span>";
  host.appendChild(legend);
}

function renderScatter() {
  const host = document.getElementById("scatterChart");
  const rows = filteredSites();
  const bench = benchmark().decYield;
  const W = 640, H = 340, left = 52, right = 24, top = 20, bottom = 46;
  const plotW = W - left - right, plotH = H - top - bottom;
  const maxX = 120;
  const maxY = 150;
  const x = (v) => left + (v / maxX) * plotW;
  const y = (v) => top + plotH - (v / maxY) * plotH;
  const svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H });
  for (let t = 0; t <= 5; t++) {
    const v = (maxY / 5) * t;
    svg.appendChild(svgEl("line", { x1: left, y1: y(v), x2: W - right, y2: y(v), stroke: "#e6edf2" }));
    svg.appendChild(svgEl("text", { x: left - 6, y: y(v) + 4, "text-anchor": "end", fill: "#5d6d7e", "font-size": 11 }, fmt(v, 0)));
  }
  [0, 15, 25, 33, 50, 100].forEach((v) => {
    svg.appendChild(svgEl("text", { x: x(v), y: H - 18, "text-anchor": "middle", fill: "#5d6d7e", "font-size": 11 }, String(v)));
  });
  svg.appendChild(svgEl("text", { x: left + plotW / 2, y: H - 4, "text-anchor": "middle", fill: "#33485c", "font-size": 12 }, "Capacity (kWp)"));
  svg.appendChild(svgEl("line", { x1: left, y1: y(bench), x2: W - right, y2: y(bench), stroke: "#b86a00", "stroke-dasharray": "5 4", "stroke-width": 1.5 }));
  svg.appendChild(svgEl("text", { x: W - right, y: y(bench) - 6, "text-anchor": "end", fill: "#b86a00", "font-size": 11, "font-weight": 700 }, "Benchmark " + fmt(bench, 1)));

  const offsets = {
    "tradehouse15kw": { dx: -10, dy: -10, anchor: "end" },
    "aptaveda15kw3": { dx: -12, dy: 4, anchor: "end" },
    "aptaveda15kw5": { dx: -12, dy: 12, anchor: "end" },
    "Rims varam": { dx: 0, dy: 20, anchor: "middle" },
    "Jijiish25kw": { dx: -12, dy: -10, anchor: "end" },
    "fathimahypermarket": { dx: 12, dy: -8, anchor: "start" },
    "Oxy india": { dx: 12, dy: 14, anchor: "start" },
    "Sharpline motors": { dx: 12, dy: -8, anchor: "start" },
    "rhythm event gallery": { dx: -12, dy: -8, anchor: "end" },
  };
  rows.forEach((s) => {
    const cx = x(s.capacity_kwp);
    const cy = y(s.decYield);
    const offline = s.status !== "Online";
    const color = offline ? "#b42318" : (s.plant_name === state.data.benchmark_site ? "#0d7a52" : "#1d5fbf");
    const c = svgEl("circle", { cx, cy, r: 7, fill: color, stroke: "#fff", "stroke-width": 1.5 });
    c.appendChild(svgEl("title", {}, s.plant_name + " · " + fmt(s.capacity_kwp, 0) + " kWp · " + fmt(s.decYield, 1) + " kWh/kWp"));
    svg.appendChild(c);
    const off = offsets[s.plant_name] || { dx: 10, dy: -8, anchor: "start" };
    svg.appendChild(svgEl("text", { x: cx + off.dx, y: cy + off.dy, "text-anchor": off.anchor, fill: "#142433", "font-size": 11 }, s.plant_name));
  });
  host.innerHTML = "";
  host.appendChild(svg);
}

function heatColor(v, min, max) {
  if (v == null) return null;
  const t = Math.max(0, Math.min(1, (v - min) / (max - min || 1)));
  // red -> amber -> green
  const stops = [
    [244, 199, 195],
    [246, 226, 168],
    [183, 224, 200],
    [31, 138, 91],
  ];
  const scaled = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const c = stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * f));
  const text = t > 0.72 ? "#fff" : "#142433";
  return { bg: "rgb(" + c.join(",") + ")", text };
}

function renderHeatmap() {
  const host = document.getElementById("heatmap");
  const rows = [...filteredSites()].sort((a, b) => b.decYield - a.decYield);
  const vals = [];
  const monthList = months();
  rows.forEach((s) => monthList.forEach((m) => { if (s.monthlyYield[m] != null) vals.push(s.monthlyYield[m]); }));
  const min = vals.length ? Math.min(...vals) : 0;
  const max = vals.length ? Math.max(...vals) : 1;
  let html = '<table class="heatmap"><thead><tr><th class="site">Site</th>' + monthList.map((m) => "<th>" + m + "</th>").join("") + "</tr></thead><tbody>";
  rows.forEach((s) => {
    html += '<tr><td class="site">' + esc(s.plant_name) + "</td>";
    monthList.forEach((m) => {
      const v = s.monthlyYield[m];
      if (v == null) html += '<td class="empty">—</td>';
      else {
        const col = heatColor(v, min, max);
        html += '<td style="background:' + col.bg + ";color:" + col.text + '" title="' + esc(s.plant_name + " " + m + ": " + fmt(v, 1) + " kWh/kWp") + '">' + fmt(v, 0) + "</td>";
      }
    });
    html += "</tr>";
  });
  html += "</tbody></table>";
  host.innerHTML = rows.length ? html : "<p>No sites match these filters.</p>";
  document.getElementById("heatLegend").innerHTML = '<span>Lower</span><span class="heat-scale"></span><span>Higher</span><span>· values are kWh/kWp</span>';
}

function fillTrendSelect() {
  const sel = document.getElementById("trendSite");
  const names = state.data.sites.map((s) => s.plant_name);
  if (!names.includes(state.trendSite)) state.trendSite = names[0];
  sel.innerHTML = names.map((n) => '<option value="' + esc(n) + '"' + (n === state.trendSite ? " selected" : "") + ">" + esc(n) + "</option>").join("");
}

function fillPortalFilter() {
  const sel = document.getElementById("portalFilter");
  const groups = [...new Set(state.data.sites.map((s) => s.portal_group).filter(Boolean))];
  sel.innerHTML = '<option value="all">All</option>' + groups.map((g) =>
    '<option value="' + esc(g) + '"' + (g === state.portal ? " selected" : "") + ">" + esc(g) + "</option>"
  ).join("");
}

function renderAll() {
  renderHeader();
  renderKpis();
  renderActions();
  renderTable();
  renderRank();
  renderTrend();
  renderScatter();
  renderHeatmap();
  document.getElementById("footnote").textContent = state.data.snapshot_note + " " + periodMeta().monthLong + " values are month-to-date. Specific yield = energy (kWh) ÷ installed capacity (kWp). Live % load factor = current power ÷ capacity.";
}

function bind() {
  document.getElementById("portalFilter").addEventListener("change", (e) => { state.portal = e.target.value; renderAll(); });
  document.getElementById("statusFilter").addEventListener("change", (e) => { state.status = e.target.value; renderAll(); });
  document.getElementById("searchBox").addEventListener("input", (e) => { state.q = e.target.value; renderAll(); });
  document.getElementById("sortKey").addEventListener("change", (e) => { state.sortKey = e.target.value; renderAll(); });
  document.getElementById("sortDir").addEventListener("change", (e) => { state.sortDir = e.target.value; renderAll(); });
  document.getElementById("trendSite").addEventListener("change", (e) => { state.trendSite = e.target.value; renderTrend(); });
  document.querySelectorAll("#siteTable th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      if (state.sortKey === key) state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      else { state.sortKey = key; state.sortDir = key === "plant_name" ? "asc" : "desc"; }
      document.getElementById("sortKey").value = ["decYield","capacity_kwp","dec_2026_kwh","today_kwh","loadFactor","unread_faults"].includes(state.sortKey) ? state.sortKey : document.getElementById("sortKey").value;
      document.getElementById("sortDir").value = state.sortDir;
      renderAll();
    });
  });
}

async function boot() {
  try {
    const res = await fetch("data.json?ts=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error("data.json " + res.status);
    const raw = await res.json();
    state.data = raw;
    raw.sites = raw.sites.map(enrich);
    state.data = raw;
    fillTrendSelect();
    fillPortalFilter();
    bind();
    renderAll();
  } catch (err) {
    document.getElementById("statusBadge").textContent = "Could not load data.json";
    document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="footnote">Dashboard data failed to load. Serve this folder over HTTP so data.json can be read.</p>');
    console.error(err);
  }
}
boot();
