(() => {
  'use strict';
  const STORAGE_KEY = 'geo-viet-growth-dashboard-v1';
  const $ = (id) => document.getElementById(id);
  const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  const format = (value) => new Intl.NumberFormat(document.documentElement.lang === 'en' ? 'en-US' : 'vi-VN').format(value);
  let rows = [];

  function parseCsv(text) {
    const matrix = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted && ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === ',' && !quoted) { row.push(cell); cell = ''; }
      else if ((ch === '\n' || ch === '\r') && !quoted) {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); if (row.some(v => v.trim())) matrix.push(row);
        row = []; cell = '';
      } else cell += ch;
    }
    row.push(cell); if (row.some(v => v.trim())) matrix.push(row);
    if (matrix.length < 2) throw new Error('CSV needs a header and at least one data row.');
    const headers = matrix.shift().map(v => v.trim().toLowerCase());
    const required = ['date', 'source', 'sessions', 'clicks', 'impressions', 'citations'];
    const missing = required.filter(h => !headers.includes(h));
    if (missing.length) throw new Error('Missing columns: ' + missing.join(', '));
    return matrix.map(values => {
      const obj = Object.fromEntries(headers.map((h, i) => [h, (values[i] || '').trim()]));
      return {
        date: obj.date, source: obj.source.toLowerCase(),
        sessions: number(obj.sessions), clicks: number(obj.clicks),
        impressions: number(obj.impressions), citations: number(obj.citations)
      };
    }).filter(r => r.date && r.source);
  }

  function renderMetrics() {
    const totals = rows.reduce((a, r) => {
      a.sessions += r.sessions; a.clicks += r.clicks;
      a.impressions += r.impressions; a.citations += r.citations;
      if (/chatgpt|openai|perplexity|copilot|claude|gemini|you\.com|phind/.test(r.source)) a.aiSessions += r.sessions;
      if (r.citations > 0) a.sources.add(r.source);
      if (r.date > a.latest) a.latest = r.date;
      return a;
    }, { sessions: 0, clicks: 0, impressions: 0, citations: 0, aiSessions: 0, sources: new Set(), latest: '—' });
    $('sessions').textContent = format(totals.sessions);
    $('clicks').textContent = format(totals.clicks);
    $('impressions').textContent = format(totals.impressions);
    $('aiSessions').textContent = format(totals.aiSessions);
    $('citationCount').textContent = format(totals.citations);
    $('sourceCount').textContent = format(totals.sources.size);
    $('latestDate').textContent = totals.latest;
    const bySource = {};
    rows.forEach(r => { if (r.citations) bySource[r.source] = (bySource[r.source] || 0) + r.citations; });
    const entries = Object.entries(bySource).sort((a,b) => b[1]-a[1]);
    $('sourceBreakdown').textContent = entries.length
      ? entries.map(([name, count]) => name + ': ' + format(count)).join(' · ')
      : (document.documentElement.lang === 'en' ? 'No citation counts in imported data.' : 'Chưa có số citation trong dữ liệu đã nhập.');
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rows)); }
    catch { $('importStatus').textContent = 'Không thể lưu dữ liệu trong trình duyệt này.'; }
  }

  async function checkTechnical() {
    const base = location.pathname.replace(/[^/]*$/, '');
    const [robots, sitemap] = await Promise.allSettled([
      fetch(base + 'robots.txt', { cache: 'no-store' }),
      fetch(base + 'sitemap.xml', { cache: 'no-store' })
    ]);
    let robotsText = '';
    if (robots.status === 'fulfilled' && robots.value.ok) {
      robotsText = await robots.value.text();
      $('robotsStatus').innerHTML = '<span class="status ok">OK</span>';
      $('robotsDetail').textContent = 'HTTP ' + robots.value.status;
    } else {
      $('robotsStatus').innerHTML = '<span class="status warn">Error</span>';
      $('robotsDetail').textContent = 'Không tải được robots.txt';
    }
    if (sitemap.status === 'fulfilled' && sitemap.value.ok) {
      const xml = await sitemap.value.text();
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const urls = [...doc.getElementsByTagNameNS('*', 'loc')].map(n => n.textContent.trim()).filter(Boolean);
      $('sitemapStatus').innerHTML = '<span class="status ok">OK</span>';
      $('sitemapDetail').textContent = 'HTTP ' + sitemap.value.status;
      $('urlCount').textContent = format(urls.length);
    } else {
      $('sitemapStatus').innerHTML = '<span class="status warn">Error</span>';
      $('sitemapDetail').textContent = 'Không tải được sitemap.xml';
      $('urlCount').textContent = '—';
    }
    const bots = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'PerplexityBot'];
    const checks = bots.map(bot => {
      const escaped = bot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const block = robotsText.split(/(?=^User-agent:)/im).find(part => new RegExp('^User-agent:\\s*' + escaped + '\\s*$', 'im').test(part));
      const allowed = block ? /^Allow:\s*\/(?:\s|$)/im.test(block) : /^User-agent:\s*\*[^\n]*\n(?:[^\n]*\n)*?Allow:\s*\//im.test(robotsText);
      return { bot, allowed };
    });
    $('botCount').textContent = format(checks.filter(x => x.allowed).length) + '/' + bots.length;
    $('botChecks').innerHTML = checks.map(x => '<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--line)"><span>' + x.bot + '</span><span class="status ' + (x.allowed ? 'ok' : 'warn') + '">' + (x.allowed ? 'Allow rule' : 'Review rule') + '</span></div>').join('');
  }

  $('loadCsv').addEventListener('click', async () => {
    const file = $('csvFile').files[0];
    if (!file) { $('importStatus').textContent = 'Chọn file CSV trước.'; return; }
    try {
      const imported = parseCsv(await file.text());
      rows = imported; save(); renderMetrics();
      $('importStatus').textContent = 'Đã nhập ' + format(rows.length) + ' dòng. Dữ liệu được lưu cục bộ.';
    } catch (error) { $('importStatus').textContent = 'CSV error: ' + error.message; }
  });
  $('template').addEventListener('click', () => {
    const csv = 'date,source,sessions,clicks,impressions,citations\n2026-12-01,google,0,0,0,0\n2026-12-01,chatgpt,0,0,0,1\n2026-12-01,perplexity,0,0,0,0\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = 'geo-growth-template.csv'; a.click(); URL.revokeObjectURL(url);
  });
  $('clearData').addEventListener('click', () => {
    rows = []; localStorage.removeItem(STORAGE_KEY); renderMetrics();
    $('importStatus').textContent = 'Đã xóa dữ liệu đã nhập.';
  });
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(saved)) rows = saved.filter(r => r && typeof r.source === 'string' && typeof r.date === 'string');
  } catch { rows = []; }
  renderMetrics(); checkTechnical();
})();