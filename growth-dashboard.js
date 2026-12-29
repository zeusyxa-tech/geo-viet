(() => {
  'use strict';
  const STORAGE_KEY = 'geo-viet-growth-dashboard-v1';
  const API_BASE = 'https://geo-viet-api.tranducanh-quanta.workers.dev';
  const AUTH_SESSION_KEY = 'geo-viet-google-session-v1';
  const $ = (id) => document.getElementById(id);
  const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  const format = (value) => new Intl.NumberFormat(document.documentElement.lang === 'en' ? 'en-US' : 'vi-VN').format(value);
  const isEnglish = document.documentElement.lang === 'en';
  let rows = [];
  let sessionToken = null;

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
      : (isEnglish ? 'No citation counts in imported data.' : 'Chưa có số citation trong dữ liệu đã nhập.');
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rows)); }
    catch { $('importStatus').textContent = isEnglish ? 'Could not save data in this browser.' : 'Không thể lưu dữ liệu trong trình duyệt này.'; }
  }

  async function checkTechnical() {
    const base = location.pathname.includes('/en/') ? '../' : location.pathname.replace(/[^/]*$/, '');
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
      $('robotsDetail').textContent = isEnglish ? 'Could not load robots.txt' : 'Không tải được robots.txt';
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
      $('sitemapDetail').textContent = isEnglish ? 'Could not load sitemap.xml' : 'Không tải được sitemap.xml';
      $('urlCount').textContent = '—';
    }
    const bots = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'PerplexityBot'];
    const checks = bots.map(bot => {
      const block = robotsText.split(/(?=^User-agent:)/im).find(part => new RegExp('^User-agent:\\s*' + bot + '\\s*$', 'im').test(part));
      const allowed = block ? /^Allow:\s*\/(?:\s|$)/im.test(block) : /^User-agent:\s*\*[^\n]*\n(?:[^\n]*\n)*?Allow:\s*\//im.test(robotsText);
      return { bot, allowed };
    });
    $('botCount').textContent = format(checks.filter(x => x.allowed).length) + '/' + bots.length;
    $('botChecks').innerHTML = checks.map(x => '<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--line)"><span>' + x.bot + '</span><span class="status ' + (x.allowed ? 'ok' : 'warn') + '">' + (x.allowed ? 'Allow rule' : 'Review rule') + '</span></div>').join('');
  }

  function setupAuthPanel() {
    const panel = document.createElement('section');
    panel.className = 'dash-panel';
    panel.id = 'googleConnection';
    panel.innerHTML = isEnglish
      ? '<h2>Google data connection</h2><p id="googleAuthStatus" class="muted" aria-live="polite">Checking Google session…</p><a class="btn btn-primary" id="googleConnect" href="' + API_BASE + '/auth/google/start">Connect Google account</a><button class="btn btn-secondary" id="googleDisconnect" type="button" hidden>Disconnect Google</button><p class="dash-small">The session is kept in this tab and survives page reloads. It is cleared when the tab session ends or the server session expires.</p>'
      : '<h2>Kết nối dữ liệu Google</h2><p id="googleAuthStatus" class="muted" aria-live="polite">Đang kiểm tra phiên Google…</p><a class="btn btn-primary" id="googleConnect" href="' + API_BASE + '/auth/google/start">Kết nối tài khoản Google</a><button class="btn btn-secondary" id="googleDisconnect" type="button" hidden>Ngắt kết nối Google</button><p class="dash-small">Phiên đăng nhập được giữ trong tab và vẫn tồn tại khi F5. Phiên sẽ bị xóa khi đóng phiên tab hoặc khi phiên phía máy chủ hết hạn.</p>';
    const dashboard = document.querySelector('.dashboard');
    dashboard.insertBefore(panel, dashboard.children[1] || null);
    return panel;
  }

  const authPanel = setupAuthPanel();
  const authStatus = $('googleAuthStatus');
  const connectLink = $('googleConnect');
  const disconnectButton = $('googleDisconnect');
  disconnectButton.addEventListener('click', async () => {
    if (!sessionToken) return;
    disconnectButton.disabled = true;
    authStatus.textContent = isEnglish ? 'Disconnecting Google…' : 'Đang ngắt kết nối Google…';
    try {
      const response = await fetch(API_BASE + '/auth/disconnect', {
        method: 'POST', headers: { Authorization: 'Bearer ' + sessionToken }, cache: 'no-store'
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'disconnect_failed');
      sessionToken = null;
      try { sessionStorage.removeItem(AUTH_SESSION_KEY); } catch { /* Ignore storage errors. */ }
      setAuthStatus(isEnglish ? 'Google disconnected.' : 'Đã ngắt kết nối Google.');
      if (!result.revoked) authStatus.textContent += isEnglish
        ? ' Local credentials were deleted; Google revocation could not be confirmed.'
        : ' Đã xóa thông tin đăng nhập cục bộ; chưa xác nhận được việc thu hồi tại Google.';
      ['ga4Sessions','ga4Users','ga4Views','ga4AiSessions','gscClicks','gscImpressions','gscCtr','gscPosition'].forEach(id => {
        const node = $(id); if (node) node.textContent = '—';
      });
      const table = $('ga4SourceTable'); if (table) table.textContent = '';
    } catch (error) {
      authStatus.textContent = (isEnglish ? 'Could not disconnect: ' : 'Không thể ngắt kết nối: ') + error.message;
    } finally { disconnectButton.disabled = false; }
  });
  function setupGoogleReportsPanel() {
    const panel = document.createElement('section');
    panel.className = 'dash-panel';
    panel.id = 'googleReports';
    panel.innerHTML = isEnglish
      ? '<h2>Live Google reports</h2><p id="googleReportsStatus" class="muted">Connect Google to load reports.</p><div class="dash-grid"><div><div class="dash-label">GA4 sessions · 28 days</div><div class="dash-value" id="ga4Sessions">—</div></div><div><div class="dash-label">GA4 users</div><div class="dash-value" id="ga4Users">—</div></div><div><div class="dash-label">GA4 page views</div><div class="dash-value" id="ga4Views">—</div></div><div><div class="dash-label">GA4 AI referrals</div><div class="dash-value" id="ga4AiSessions">—</div></div><div><div class="dash-label">GSC clicks · top 25 queries</div><div class="dash-value" id="gscClicks">—</div></div><div><div class="dash-label">GSC impressions · top 25 queries</div><div class="dash-value" id="gscImpressions">—</div></div><div><div class="dash-label">GSC CTR · top 25 queries</div><div class="dash-value" id="gscCtr">—</div></div><div><div class="dash-label">GSC position · top 25 queries</div><div class="dash-value" id="gscPosition">—</div></div></div><div id="ga4SourceTable" style="margin-top:16px"></div><div class="dash-actions" style="margin-top:14px"><button class="btn btn-primary" id="refreshGoogleReports" type="button">Refresh Google reports</button></div><p class="dash-small">GA4 Property: 571854392 · Search Console property: https://zeusyxa-tech.github.io/geo-viet/ · Last 28 days, excluding today.</p>'
      : '<h2>Báo cáo Google trực tiếp</h2><p id="googleReportsStatus" class="muted">Hãy kết nối Google để tải báo cáo.</p><div class="dash-grid"><div><div class="dash-label">GA4 sessions · 28 ngày</div><div class="dash-value" id="ga4Sessions">—</div></div><div><div class="dash-label">GA4 người dùng</div><div class="dash-value" id="ga4Users">—</div></div><div><div class="dash-label">GA4 AI referrals</div><div class="dash-value" id="ga4AiSessions">—</div></div><div><div class="dash-label">GSC lượt nhấp · 25 truy vấn đầu</div><div class="dash-value" id="gscClicks">—</div></div><div><div class="dash-label">GSC lượt hiển thị · 25 truy vấn đầu</div><div class="dash-value" id="gscImpressions">—</div></div><div><div class="dash-label">GSC CTR · 25 truy vấn đầu</div><div class="dash-value" id="gscCtr">—</div></div><div><div class="dash-label">GSC vị trí · 25 truy vấn đầu</div><div class="dash-value" id="gscPosition">—</div></div></div><div class="dash-actions" style="margin-top:14px"><button class="btn btn-primary" id="refreshGoogleReports" type="button">Làm mới báo cáo Google</button></div><p class="dash-small">GA4 Property: 571854392 · Search Console: https://zeusyxa-tech.github.io/geo-viet/ · 28 ngày gần nhất, không tính hôm nay.</p>';
    authPanel.insertAdjacentElement('afterend', panel);
    $('refreshGoogleReports').addEventListener('click', loadGoogleReports);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function aiPlatform(sourceMedium) {
    const value = String(sourceMedium || '').toLowerCase();
    const platforms = [
      ['ChatGPT', /chatgpt|openai/], ['Perplexity', /perplexity/],
      ['Gemini', /gemini|bard/], ['Copilot', /copilot|bingchat/],
      ['Claude', /claude/], ['You.com', /you\.com|youcom/],
      ['Phind', /phind/], ['Poe', /poe\.com|poe/],
      ['Meta AI', /meta\.ai/], ['DeepSeek', /deepseek/],
      ['Grok', /grok|x\.com/], ['Mistral', /mistral/]
    ];
    const match = platforms.find(([, pattern]) => pattern.test(value));
    return match ? match[0] : '';
  }
  function renderGa4Sources(data) {
    const rows = (data.rows || []).map(row => {
      const source = row.dimensionValues && row.dimensionValues[0] ? row.dimensionValues[0].value : '(unknown)';
      const metrics = row.metricValues || [];
      return { source, sessions: number(metrics[0] && metrics[0].value), users: number(metrics[1] && metrics[1].value), platform: aiPlatform(source) };
    }).sort((a, b) => b.sessions - a.sessions);
    const aiRows = (data.aiRows || []).map(row => ({ sessions: number(row.metricValues && row.metricValues[0] && row.metricValues[0].value) }));
    $('ga4AiSessions').textContent = format(aiRows.reduce((sum, row) => sum + row.sessions, 0));
    const table = $('ga4SourceTable');
    const visible = rows.slice(0, 20);
    const heading = isEnglish ? 'Top GA4 traffic sources (source / medium)' : 'Top nguồn truy cập GA4 (source / medium)';
    const note = isEnglish
      ? 'AI referrals are sessions attributed by GA4 to recognizable AI source / medium names, queried separately from the top-25 traffic table. This does not measure AI citations, untagged visits, or every visit influenced by an AI answer.'
      : 'AI referral là phiên được GA4 gán cho tên nguồn AI nhận diện được, truy vấn riêng ngoài bảng 25 nguồn truy cập hàng đầu. Chỉ số này không đo citation, lượt truy cập không có referrer hoặc mọi lượt truy cập chịu ảnh hưởng từ câu trả lời AI.';
    const empty = isEnglish ? 'No source / medium rows returned for this period.' : 'GA4 chưa trả về dòng source / medium nào trong khoảng thời gian này.';
    table.innerHTML = '<h3>' + heading + '</h3><p class="dash-small">' + note + '</p>' + (visible.length
      ? '<div style="overflow-x:auto"><table class="dash-table"><thead><tr><th>' + (isEnglish ? 'Source / medium' : 'Nguồn / medium') + '</th><th>' + (isEnglish ? 'Sessions' : 'Sessions') + '</th><th>' + (isEnglish ? 'Classification' : 'Phân loại') + '</th></tr></thead><tbody>' +
        visible.map(row => '<tr><td>' + escapeHtml(row.source) + '</td><td>' + format(row.sessions) + '</td><td>' + (row.platform ? escapeHtml(row.platform) : (isEnglish ? 'Other' : 'Khác')) + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<p class="muted">' + empty + '</p>');
  }

  async function loadGoogleReports() {
    const status = $('googleReportsStatus');
    if (!sessionToken) {
      status.textContent = isEnglish ? 'Connect Google first to view private reports.' : 'Hãy kết nối Google trước để xem báo cáo riêng tư.';
      return;
    }
    status.textContent = isEnglish ? 'Loading GA4 and Search Console…' : 'Đang tải dữ liệu GA4 và Search Console…';
    const headers = { Authorization: 'Bearer ' + sessionToken };
    const requests = await Promise.allSettled([
      fetch(API_BASE + '/api/ga4/report?propertyId=571854392&startDate=28daysAgo&endDate=yesterday', { headers, cache: 'no-store' }),
      fetch(API_BASE + '/api/gsc/performance?siteUrl=' + encodeURIComponent('https://zeusyxa-tech.github.io/geo-viet/') + '&startDate=28daysAgo&endDate=yesterday', { headers, cache: 'no-store' })
    ]);
    const errors = [];
    if (requests[0].status === 'fulfilled' && requests[0].value.ok) {
      const data = await requests[0].value.json();
      const totals = data.totals && data.totals[0] && data.totals[0].metricValues;
      const values = totals || (data.rows || []).reduce((sum, row) => {
        (row.metricValues || []).forEach((metric, i) => sum[i] = (sum[i] || 0) + number(metric.value));
        return sum;
      }, []);
      const val = i => number(values[i] && values[i].value !== undefined ? values[i].value : values[i]);
      $('ga4Sessions').textContent = format(val(0));
      $('ga4Users').textContent = format(val(1));
      $('ga4Views').textContent = format(val(2));
      renderGa4Sources(data);
    } else errors.push(requests[0].status === 'fulfilled' ? 'GA4: HTTP ' + requests[0].value.status : 'GA4: network error');
    if (requests[1].status === 'fulfilled' && requests[1].value.ok) {
      const data = await requests[1].value.json();
      const totals = data.totals || { clicks: 0, impressions: 0, position: 0, ctr: 0 };
      $('gscClicks').textContent = format(totals.clicks);
      $('gscImpressions').textContent = format(totals.impressions);
      $('gscCtr').textContent = number(totals.ctr) ? (number(totals.ctr) * 100).toFixed(2) + '%' : '0%';
      $('gscPosition').textContent = totals.impressions ? (totals.position / totals.impressions).toFixed(1) : '—';
    } else errors.push(requests[1].status === 'fulfilled' ? 'Search Console: HTTP ' + requests[1].value.status : 'Search Console: network error');
    status.textContent = errors.length
      ? (isEnglish ? 'Some reports could not load: ' : 'Một số báo cáo chưa tải được: ') + errors.join(' · ')
      : (isEnglish ? 'Live Google data loaded successfully.' : 'Đã tải dữ liệu Google thực tế thành công.');
  }
  setupGoogleReportsPanel();


  function setAuthStatus(message, connected = false) {
    authStatus.textContent = message;
    connectLink.textContent = connected
      ? (isEnglish ? 'Reconnect Google account' : 'Kết nối lại tài khoản Google')
      : (isEnglish ? 'Connect Google account' : 'Kết nối tài khoản Google');
    authPanel.dataset.connected = connected ? 'true' : 'false';
    disconnectButton.hidden = !connected;
  }

  async function verifySession(token) {
    const response = await fetch(API_BASE + '/auth/session', {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store'
    });
    if (!response.ok) throw new Error(response.status === 401 ? 'session_invalid' : 'session_check_failed');
    const result = await response.json();
    if (!result.ok || !result.connected) throw new Error('session_invalid');
    return true;
  }

  async function restoreGoogleSession() {
    let savedToken = null;
    try { savedToken = sessionStorage.getItem(AUTH_SESSION_KEY); } catch { /* Storage may be unavailable. */ }
    if (!savedToken) {
      setAuthStatus(isEnglish ? 'Google account is not connected. Connect to continue.' : 'Chưa kết nối tài khoản Google. Hãy kết nối để tiếp tục.');
      return;
    }
    sessionToken = savedToken;
    try {
      await verifySession(sessionToken);
      setAuthStatus(isEnglish
        ? 'Google account connected. The session was restored in this tab.'
        : 'Đã khôi phục kết nối Google thành công trong tab này.', true);
      loadGoogleReports();
    } catch {
      sessionToken = null;
      try { sessionStorage.removeItem(AUTH_SESSION_KEY); } catch { /* Ignore storage errors. */ }
      setAuthStatus(isEnglish
        ? 'The saved session has expired. Connect Google again.'
        : 'Phiên đăng nhập đã hết hạn. Hãy kết nối Google lại.');
    }
  }

  async function completeGoogleOAuth() {
    const params = new URLSearchParams(location.hash.slice(1));
    const code = params.get('google_oauth_code');
    if (!code) return;
    // Remove the one-time code from the address bar before making any request.
    history.replaceState(null, '', location.pathname + location.search);
    connectLink.setAttribute('aria-disabled', 'true');
    connectLink.style.pointerEvents = 'none';
    setAuthStatus(isEnglish ? 'Completing Google sign-in…' : 'Đang hoàn tất đăng nhập Google…');
    try {
      const response = await fetch(API_BASE + '/auth/google/exchange', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
        cache: 'no-store'
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.session_token) {
        const detail = result.error || 'exchange_failed';
        throw new Error(detail);
      }
      sessionToken = result.session_token;
      await verifySession(sessionToken);
      try { sessionStorage.setItem(AUTH_SESSION_KEY, sessionToken); } catch { /* Keep the in-memory session if storage is unavailable. */ }
      setAuthStatus(isEnglish
        ? 'Google account connected. The session is active in this tab.'
        : 'Đã kết nối Google thành công. Phiên đăng nhập đang hoạt động trong tab này.', true);
      loadGoogleReports();
    } catch (error) {
      sessionToken = null;
      try { sessionStorage.removeItem(AUTH_SESSION_KEY); } catch { /* Ignore storage errors. */ }
      const expired = /expired|invalid|exchange_code/.test(error.message);
      setAuthStatus(isEnglish
        ? (expired ? 'The sign-in code expired or was already used. Connect again.' : 'Google sign-in could not be completed: ' + error.message)
        : (expired ? 'Mã đăng nhập đã hết hạn hoặc đã được sử dụng. Hãy kết nối lại.' : 'Chưa thể hoàn tất đăng nhập Google: ' + error.message));
    } finally {
      connectLink.removeAttribute('aria-disabled');
      connectLink.style.pointerEvents = '';
    }
  }

  $('loadCsv').addEventListener('click', async () => {
    const file = $('csvFile').files[0];
    if (!file) { $('importStatus').textContent = isEnglish ? 'Choose a CSV file first.' : 'Chọn file CSV trước.'; return; }
    try {
      const imported = parseCsv(await file.text());
      rows = imported; save(); renderMetrics();
      $('importStatus').textContent = (isEnglish ? 'Imported ' : 'Đã nhập ') + format(rows.length) + (isEnglish ? ' rows. Data is stored locally.' : ' dòng. Dữ liệu được lưu cục bộ.');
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
    $('importStatus').textContent = isEnglish ? 'Imported data cleared.' : 'Đã xóa dữ liệu đã nhập.';
  });
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(saved)) rows = saved.filter(r => r && typeof r.source === 'string' && typeof r.date === 'string');
  } catch { rows = []; }
  renderMetrics();
  checkTechnical();
  const oauthCodePresent = new URLSearchParams(location.hash.slice(1)).has('google_oauth_code');
  if (oauthCodePresent) completeGoogleOAuth();
  else restoreGoogleSession();
})();