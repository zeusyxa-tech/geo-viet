(function () {
  const form = document.getElementById('sourceForm');
  const source = document.getElementById('htmlSource');
  const fileInput = document.getElementById('htmlFile');
  const results = document.getElementById('auditResults');
  const scoreNode = document.getElementById('auditScore');
  const summary = document.getElementById('auditSummary');
  const isEn = document.documentElement.lang === 'en';
  const t = (vi, en) => isEn ? en : vi;

  if (!form || !source || !results) return;

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      summary.textContent = t('File quá lớn. Vui lòng chọn HTML dưới 2 MB.', 'File is too large. Please choose an HTML file under 2 MB.');
      fileInput.value = '';
      return;
    }
    source.value = await file.text();
    summary.textContent = t('Đã tải mã HTML. Bấm “Chạy audit” để phân tích.', 'HTML loaded. Select “Run audit” to analyze it.');
  });

  function analyze(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const checks = [];
    const add = (name, ok, detail, weight) => checks.push({name, ok, detail, weight});
    const title = (doc.querySelector('title')?.textContent || '').trim();
    const description = (doc.querySelector('meta[name="description"]')?.getAttribute('content') || '').trim();
    const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
    const h1s = [...doc.querySelectorAll('h1')];
    const headings = [...doc.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    const lang = doc.documentElement.getAttribute('lang') || '';
    const viewport = doc.querySelector('meta[name="viewport"]');
    const robots = (doc.querySelector('meta[name="robots"]')?.content || '').toLowerCase();
    const schemaNodes = [...doc.querySelectorAll('script[type="application/ld+json"]')];
    let schemaValid = false;
    let schemaDetail = t('Không tìm thấy JSON-LD.', 'No JSON-LD block found.');
    if (schemaNodes.length) {
      try {
        schemaNodes.forEach(node => JSON.parse(node.textContent));
        schemaValid = true;
        schemaDetail = t(schemaNodes.length + ' khối JSON-LD hợp lệ về cú pháp.', schemaNodes.length + ' JSON-LD block(s) are syntactically valid.');
      } catch (e) {
        schemaDetail = t('Có khối JSON-LD không phải JSON hợp lệ.', 'At least one JSON-LD block is not valid JSON.');
      }
    }
    const images = [...doc.querySelectorAll('img')];
    const missingAlt = images.filter(img => !img.hasAttribute('alt'));
    const links = [...doc.querySelectorAll('a[href]')];
    const pageUrl = (() => {
      try { return new URL(canonical || window.location.href, window.location.href); }
      catch (_) { return new URL(window.location.href); }
    })();
    const internalLinks = links.filter(a => {
      const href = (a.getAttribute('href') || '').trim();
      if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/i.test(href)) return false;
      try {
        const targetUrl = new URL(href, pageUrl);
        return targetUrl.origin === pageUrl.origin;
      } catch (_) {
        return false;
      }
    });
    const emptyLinks = links.filter(a => !(a.textContent || '').trim() && !a.querySelector('img[alt]'));
    const noindex = robots.includes('noindex');

    add(t('Thẻ title', 'Title tag'), title.length >= 30 && title.length <= 60,
      title ? t(title.length + ' ký tự: ', title.length + ' characters: ') + title : t('Thiếu thẻ title.', 'Missing title tag.'), 2);
    add(t('Meta description', 'Meta description'), description.length >= 70 && description.length <= 160,
      description ? t(description.length + ' ký tự.', description.length + ' characters.') : t('Thiếu meta description.', 'Missing meta description.'), 2);
    add(t('Canonical URL', 'Canonical URL'), !!canonical,
      canonical || t('Chưa khai báo canonical.', 'No canonical URL declared.'), 2);
    add('H1', h1s.length === 1,
      t('Tìm thấy ', 'Found ') + h1s.length + t(' thẻ H1.', ' H1 tag(s).'), 2);
    add(t('Ngôn ngữ trang', 'Document language'), !!lang,
      lang ? 'lang="' + lang + '"' : t('Thiếu thuộc tính lang trên thẻ html.', 'Missing lang attribute on the html element.'), 1);
    add('Viewport', !!viewport,
      viewport ? t('Đã có meta viewport.', 'Viewport meta is present.') : t('Thiếu meta viewport.', 'Missing viewport meta.'), 1);
    add(t('Structured data JSON-LD', 'JSON-LD structured data'), schemaValid,
      schemaDetail, 1);
    add(t('Cấu trúc heading', 'Heading structure'), headings.length > 1 && (h1s.length === 1),
      t('Tổng cộng ', 'Found ') + headings.length + t(' heading; kiểm tra thứ tự H1–H6 thủ công.', ' heading(s); review H1–H6 order manually.'), 1);
    add(t('Alt text hình ảnh', 'Image alt text'), images.length === 0 || missingAlt.length === 0,
      t(images.length + ' ảnh; ' + missingAlt.length + ' ảnh thiếu thuộc tính alt.', images.length + ' image(s); ' + missingAlt.length + ' missing alt attribute.'), 1);
    add(t('Liên kết nội bộ', 'Internal links'), internalLinks.length >= 2,
      t('Tìm thấy ' + internalLinks.length + ' liên kết có vẻ là nội bộ.', internalLinks.length + ' link(s) appear to be internal.'), 1);
    add(t('Liên kết có nội dung', 'Descriptive links'), emptyLinks.length === 0,
      t(emptyLinks.length + ' liên kết không có text/alt mô tả.', emptyLinks.length + ' link(s) have no descriptive text or image alt.'), 1);
    add(t('Không chặn index', 'Indexing directive'), !noindex,
      noindex ? t('Meta robots đang chứa noindex.', 'Robots meta contains noindex.') : t('Không thấy noindex trong meta robots.', 'No noindex directive found in robots meta.'), 2);

    const total = checks.reduce((n, c) => n + c.weight, 0);
    const earned = checks.reduce((n, c) => n + (c.ok ? c.weight : 0), 0);
    return {checks, score: Math.round(earned / total * 100), title, description, canonical};
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const html = source.value.trim();
    if (!html) {
      summary.textContent = t('Hãy dán mã nguồn HTML hoặc tải lên một file .html trước.', 'Paste HTML source or upload an .html file first.');
      return;
    }
    const report = analyze(html);
    scoreNode.textContent = report.score + '/100';
    summary.textContent = t('Đã phân tích mã HTML được cung cấp. Đây là kiểm tra on-page sơ bộ, không phải crawl toàn website.', 'Analyzed the supplied HTML. This is a preliminary on-page review, not a full-site crawl.');
    results.replaceChildren();
    report.checks.forEach(check => {
      const item = document.createElement('article');
      item.className = 'audit-item';
      const heading = document.createElement('h3');
      heading.textContent = (check.ok ? '✓ ' : '• ') + check.name;
      const detail = document.createElement('p');
      detail.textContent = check.detail;
      const status = document.createElement('span');
      status.className = check.ok ? 'audit-status pass' : 'audit-status review';
      status.textContent = check.ok ? t('Đạt kiểm tra cơ bản', 'Basic check passed') : t('Cần xem lại', 'Needs review');
      item.append(heading, detail, status);
      results.append(item);
    });
  });
})();