// Self-contained private dashboard page served at GET /dashboard.
// No build step, no framework: one HTML string with inline CSS and a small
// vanilla-JS client that fetches /v1/stats and /v1/stats/history and renders
// KPIs, a history chart (Chart.js via CDN), rating distribution, category
// averages and top recommendations. Intentionally unauthenticated for now —
// the data is the same anonymous aggregate that /v1/stats already exposes.
export const DASHBOARD_HTML = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Paul AI GEO Analyzer — Statistik</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>
<style>
  :root { --teal:#0d9488; --teal-d:#0f766e; --ink:#1f2937; --muted:#6b7280; --line:#e5e7eb; --bg:#f8fafc; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif; }
  header { background:linear-gradient(90deg,var(--teal),var(--teal-d)); color:#fff; padding:20px 24px; }
  header h1 { margin:0; font-size:20px; font-weight:700; }
  header .sub { opacity:.85; font-size:13px; margin-top:2px; }
  main { max-width:1040px; margin:0 auto; padding:24px; }
  .kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:14px; margin-bottom:20px; }
  .kpi { background:#fff; border:1px solid var(--line); border-radius:12px; padding:16px; }
  .kpi .v { font-size:30px; font-weight:700; color:var(--teal-d); line-height:1; }
  .kpi .l { font-size:12px; color:var(--muted); margin-top:6px; text-transform:uppercase; letter-spacing:.03em; }
  .card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:18px; margin-bottom:20px; }
  .card h2 { margin:0 0 14px; font-size:15px; font-weight:600; }
  .card-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; }
  .card-head h2 { margin:0; }
  .ranges button { border:1px solid var(--line); background:#fff; color:var(--muted); border-radius:8px; padding:5px 11px; font-size:13px; cursor:pointer; margin-left:6px; }
  .ranges button.active { background:var(--teal); border-color:var(--teal); color:#fff; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:20px; }
  @media (max-width:720px){ .grid { grid-template-columns:1fr; } }
  .bar-row { display:grid; grid-template-columns:140px 1fr 64px; align-items:center; gap:10px; margin:7px 0; font-size:13px; }
  .bar-row .name { color:var(--ink); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .bar-track { background:#f1f5f9; border-radius:6px; height:16px; overflow:hidden; }
  .bar-fill { height:100%; border-radius:6px; background:var(--teal); }
  .bar-row .val { text-align:right; color:var(--muted); font-variant-numeric:tabular-nums; }
  .updated { font-size:12px; color:var(--muted); margin-top:6px; }
  canvas { max-height:300px; }
  .err { color:#b91c1c; }
  .section-title { margin:34px 0 4px; font-size:18px; font-weight:700; }
  .section-sub { color:var(--muted); font-size:13px; margin:0 0 16px; }
  table.list { width:100%; border-collapse:collapse; font-size:13px; }
  table.list th { text-align:left; color:var(--muted); font-weight:500; padding:6px 8px; border-bottom:1px solid var(--line); }
  table.list td { padding:7px 8px; border-bottom:1px solid var(--line); vertical-align:top; }
  table.list td.num { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  table.list td.url { max-width:420px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  table.list a { color:var(--teal-d); text-decoration:none; }
  .pill { display:inline-block; padding:1px 8px; border-radius:999px; font-size:12px; background:#f1f5f9; color:var(--muted); }
</style>
</head>
<body>
<header>
  <h1>Paul AI GEO Analyzer — Statistik</h1>
  <div class="sub">Anonyme Nutzungsstatistik · privat</div>
</header>
<main>
  <section class="kpis" id="kpis"></section>

  <section class="card">
    <div class="card-head">
      <h2>Verlauf</h2>
      <div class="ranges" id="ranges">
        <button data-days="30">30 T</button>
        <button data-days="90" class="active">90 T</button>
        <button data-days="365">1 J</button>
      </div>
    </div>
    <canvas id="histChart"></canvas>
  </section>

  <div class="grid">
    <section class="card"><h2>Bewertungsverteilung</h2><div id="ratings"></div></section>
    <section class="card"><h2>Kategorie-Durchschnitt (0–5)</h2><div id="cats"></div></section>
  </div>

  <section class="card">
    <h2>Häufigste Empfehlungen</h2>
    <div id="recs"></div>
  </section>

  <div class="updated" id="updated"></div>

  <h2 class="section-title">Online-Checks</h2>
  <p class="section-sub">Prüfungen auf geo.mauch.rocks/check, letzte 30 Tage · Daten werden nach 12 Monaten gelöscht</p>
  <section class="kpis" id="oc-kpis"></section>
  <section class="card"><h2>Checks pro Tag</h2><canvas id="ocChart"></canvas></section>
  <div class="grid">
    <section class="card"><h2>Bewertungsverteilung</h2><div id="oc-ratings"></div></section>
    <section class="card"><h2>Fehler</h2><div id="oc-errors"></div></section>
  </div>
  <section class="card"><h2>Häufigste Befunde</h2><div id="oc-findings"></div></section>
  <section class="card"><h2>Meistgeprüfte Domains</h2><div id="oc-hosts"></div></section>
  <section class="card"><h2>Letzte Checks</h2><div id="oc-recent"></div></section>
</main>

<script>
  var CAT_LABELS = {
    contentClarity: 'Inhaltliche Klarheit',
    answerability: 'Beantwortbarkeit',
    trustSources: 'Vertrauen & Quellen',
    machineReadability: 'Maschinenlesbarkeit',
    aiCitation: 'KI-Zitierbarkeit',
    onPageSeo: 'On-Page-SEO'
  };
  var RATING_ORDER = ['poor','moderate','good','excellent'];
  var RATING_LABELS = { poor:'Kritisch', moderate:'Mittel', good:'Gut', excellent:'Exzellent' };
  var RATING_COLORS = { poor:'#ef4444', moderate:'#eab308', good:'#84cc16', excellent:'#22c55e' };

  function el(id){ return document.getElementById(id); }
  function pretty(key){ return key.replace(/_/g,' ').replace(/^./, function(c){ return c.toUpperCase(); }); }
  function barRow(name, pct, val, color){
    var row = document.createElement('div'); row.className = 'bar-row';
    var n = document.createElement('div'); n.className = 'name'; n.textContent = name; n.title = name;
    var track = document.createElement('div'); track.className = 'bar-track';
    var fill = document.createElement('div'); fill.className = 'bar-fill';
    fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (color) fill.style.background = color;
    track.appendChild(fill);
    var v = document.createElement('div'); v.className = 'val'; v.textContent = val;
    row.appendChild(n); row.appendChild(track); row.appendChild(v);
    return row;
  }

  function renderKpis(s){
    var tiles = [
      { v: s.totalAnalyses, l: 'Analysen gesamt' },
      { v: s.avgScore + ' / ' + s.maxScore, l: 'Ø Score' },
      { v: s.uniqueInstalls, l: 'Installationen' }
    ];
    var box = el('kpis'); box.innerHTML = '';
    tiles.forEach(function(t){
      var d = document.createElement('div'); d.className = 'kpi';
      var v = document.createElement('div'); v.className = 'v'; v.textContent = t.v;
      var l = document.createElement('div'); l.className = 'l'; l.textContent = t.l;
      d.appendChild(v); d.appendChild(l); box.appendChild(d);
    });
  }

  function renderRatings(s){
    var box = el('ratings'); box.innerHTML = '';
    var total = 0; RATING_ORDER.forEach(function(k){ total += (s.ratingDistribution[k] || 0); });
    RATING_ORDER.forEach(function(k){
      var n = s.ratingDistribution[k] || 0;
      var pct = total > 0 ? (n/total*100) : 0;
      box.appendChild(barRow(RATING_LABELS[k], pct, n + ' (' + Math.round(pct) + '%)', RATING_COLORS[k]));
    });
  }

  function renderCats(s){
    var box = el('cats'); box.innerHTML = '';
    Object.keys(s.categoryAverages).sort(function(a,b){ return s.categoryAverages[a]-s.categoryAverages[b]; })
      .forEach(function(k){
        var avg = s.categoryAverages[k];
        box.appendChild(barRow(CAT_LABELS[k] || k, avg/5*100, avg.toFixed(1)));
      });
  }

  function renderRecs(s){
    var box = el('recs'); box.innerHTML = '';
    s.topRecommendations.forEach(function(r){
      box.appendChild(barRow(pretty(r.key), r.pct, r.count + ' (' + r.pct + '%)'));
    });
  }

  var chart = null;
  function renderHistory(points){
    var labels = points.map(function(p){ var d = p.day.slice(5).split('-'); return d[1] + '.' + d[0]; });
    var analyses = points.map(function(p){ return p.analyses; });
    var avg = points.map(function(p){ return p.avgScore; });
    var ctx = el('histChart').getContext('2d');
    if (chart) chart.destroy();
    chart = new Chart(ctx, {
      data: {
        labels: labels,
        datasets: [
          { type:'bar', label:'Analysen/Tag', data:analyses, backgroundColor:'rgba(13,148,136,.35)', borderColor:'#0d9488', borderWidth:1, yAxisID:'y' },
          { type:'line', label:'Ø Score', data:avg, borderColor:'#f59e0b', backgroundColor:'#f59e0b', tension:.3, spanGaps:true, yAxisID:'y1', pointRadius:2 }
        ]
      },
      options: {
        responsive:true, maintainAspectRatio:false, interaction:{ mode:'index', intersect:false },
        scales: {
          y:{ beginAtZero:true, position:'left', title:{ display:true, text:'Analysen' } },
          y1:{ beginAtZero:true, max:30, position:'right', grid:{ drawOnChartArea:false }, title:{ display:true, text:'Ø Score' } }
        }
      }
    });
  }

  function loadHistory(days){
    fetch('/v1/stats/history?days=' + days).then(function(r){ return r.json(); })
      .then(function(d){ renderHistory(d.points || []); })
      .catch(function(){ el('histChart').replaceWith(Object.assign(document.createElement('p'),{className:'err',textContent:'Verlauf konnte nicht geladen werden.'})); });
  }

  fetch('/v1/stats').then(function(r){ return r.json(); }).then(function(s){
    renderKpis(s); renderRatings(s); renderCats(s); renderRecs(s);
    el('updated').textContent = 'Stand: ' + new Date(s.updatedAt).toLocaleString('de-CH');
  }).catch(function(){ el('kpis').innerHTML = '<p class="err">Statistik konnte nicht geladen werden.</p>'; });

  el('ranges').addEventListener('click', function(e){
    var btn = e.target.closest('button'); if (!btn) return;
    Array.prototype.forEach.call(el('ranges').children, function(b){ b.classList.remove('active'); });
    btn.classList.add('active');
    loadHistory(btn.getAttribute('data-days'));
  });

  loadHistory(90);

  // --- Online checks (protected endpoint, same basic auth as this page) ---
  var ERROR_LABELS = { blocked:'Adresse gesperrt', robots:'robots.txt verbietet', unreachable:'Nicht erreichbar', http_error:'HTTP-Fehler', not_html:'Kein HTML', timeout:'Zeitüberschreitung', busy:'Ausgelastet', domain_limit:'Tageslimit Domain', failed:'Fehlgeschlagen' };
  function cell(tr, text, cls, href){
    var td = document.createElement('td'); if (cls) td.className = cls;
    if (href) { var a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = text; td.appendChild(a); }
    else td.textContent = text;
    td.title = text; tr.appendChild(td);
  }
  function table(box, heads, rows){
    var t = document.createElement('table'); t.className = 'list';
    var h = document.createElement('tr');
    heads.forEach(function(x){ var th = document.createElement('th'); th.textContent = x; h.appendChild(th); });
    t.appendChild(h); rows.forEach(function(r){ t.appendChild(r); }); box.innerHTML = ''; box.appendChild(t);
  }
  var ocChart = null;
  function renderOnline(d){
    if (d.missing || !d.checks) {
      el('oc-kpis').innerHTML = '<p class="section-sub">Noch keine Online-Checks gespeichert.</p>';
      if (d.missing) return;
    }
    var tiles = [
      { v: d.checks, l: 'Checks' },
      { v: d.hosts, l: 'Domains' },
      { v: d.avgScore === null ? '–' : d.avgScore + ' / 30', l: 'Ø Score (frisch)' },
      { v: d.cached, l: 'Aus dem Cache' },
      { v: d.errors, l: 'Fehler' },
      { v: d.avgSeconds === null ? '–' : d.avgSeconds + ' s', l: 'Ø Dauer' }
    ];
    var box = el('oc-kpis'); box.innerHTML = '';
    tiles.forEach(function(t){
      var k = document.createElement('div'); k.className = 'kpi';
      var v = document.createElement('div'); v.className = 'v'; v.textContent = t.v;
      var l = document.createElement('div'); l.className = 'l'; l.textContent = t.l;
      k.appendChild(v); k.appendChild(l); box.appendChild(k);
    });
    if (ocChart) ocChart.destroy();
    ocChart = new Chart(el('ocChart').getContext('2d'), {
      type: 'bar',
      data: { labels: d.perDay.map(function(p){ var x = p.day.slice(5).split('-'); return x[1] + '.' + x[0]; }),
              datasets: [{ label:'Checks', data: d.perDay.map(function(p){ return p.checks; }), backgroundColor:'rgba(13,148,136,.35)', borderColor:'#0d9488', borderWidth:1 }] },
      options: { responsive:true, maintainAspectRatio:false, plugins:{ legend:{ display:false } }, scales:{ y:{ beginAtZero:true, ticks:{ precision:0 } } } }
    });
    var rb = el('oc-ratings'); rb.innerHTML = '';
    var total = 0; RATING_ORDER.forEach(function(k){ total += (d.ratingDistribution[k] || 0); });
    RATING_ORDER.forEach(function(k){
      var n = d.ratingDistribution[k] || 0, pct = total ? n / total * 100 : 0;
      rb.appendChild(barRow(RATING_LABELS[k], pct, n + ' (' + Math.round(pct) + '%)', RATING_COLORS[k]));
    });
    var eb = el('oc-errors'); eb.innerHTML = '';
    var maxE = d.errorCodes.reduce(function(m, e){ return Math.max(m, e.count); }, 0);
    if (!d.errorCodes.length) eb.innerHTML = '<p class="section-sub">Keine Fehler.</p>';
    d.errorCodes.forEach(function(e){ eb.appendChild(barRow(ERROR_LABELS[e.code] || e.code, maxE ? e.count / maxE * 100 : 0, String(e.count), '#94a3b8')); });
    var fb = el('oc-findings'); fb.innerHTML = '';
    d.topFindings.forEach(function(f){ fb.appendChild(barRow(pretty(f.key), f.pct, f.count + ' (' + f.pct + '%)')); });
    table(el('oc-hosts'), ['Domain', 'Checks', 'Ø Score', 'Zuletzt'], d.topHosts.map(function(h){
      var tr = document.createElement('tr');
      cell(tr, h.host, 'url', 'https://' + h.host); cell(tr, String(h.checks), 'num');
      cell(tr, h.avgScore === null ? '–' : String(h.avgScore), 'num'); cell(tr, new Date(h.last).toLocaleString('de-CH'), 'num');
      return tr;
    }));
    table(el('oc-recent'), ['Zeit', 'Adresse', 'Ergebnis'], d.recent.map(function(r){
      var tr = document.createElement('tr');
      cell(tr, new Date(r.created_at).toLocaleString('de-CH'), 'num');
      cell(tr, r.final_url || r.url, 'url', r.final_url || r.url);
      cell(tr, r.status === 'ok' ? (r.score + ' · ' + (RATING_LABELS[r.rating_level] || r.rating_level) + (r.cached ? ' · Cache' : '')) : (ERROR_LABELS[r.error_code] || r.error_code), 'num');
      return tr;
    }));
  }
  fetch('/dashboard/online-checks?days=30', { credentials: 'same-origin' })
    .then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(renderOnline)
    .catch(function(){ el('oc-kpis').innerHTML = '<p class="err">Online-Checks konnten nicht geladen werden.</p>'; });
</script>
</body>
</html>`;
