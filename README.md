# GEO Việt Nam — site mẫu cho GitHub Pages

Đây là một micro-site tĩnh tối ưu cho **SEO + GEO** bằng tiếng Việt.

## File có sẵn
- `index.html` — landing page trụ cột
- `checklist.html` — checklist GEO 30 ngày
- `tool.html` — tool tạo prompt audit GEO
- `audit.html` — GEO Audit 2.0: kiểm tra HTML on-page trực tiếp trong trình duyệt
- `audit.js` — logic phân tích HTML cục bộ
- `styles.css` — style chung
- `script.js` — JS cho tool
- `robots.txt`
- `sitemap.xml`
- `llms.txt`
- `404.html`

## Trạng thái hiện tại
Bản workspace này đã được cập nhật theo GitHub username hiện tại:

```text
zeusyxa-tech
```

URL project page đang dùng là:

```text
https://zeusyxa-tech.github.io/geo-viet/
```

## Cách đẩy lên GitHub Pages

### Cách 1 — đơn giản nhất, dùng repo project page
1. Tạo repo mới trên GitHub, ví dụ: `geo-viet`
2. Upload toàn bộ file trong thư mục này lên repo đó
3. Vào **Settings** → **Pages**
4. Ở **Build and deployment** chọn:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main`
   - **Folder**: `/ (root)`
5. Save
6. Đợi 1–3 phút, site sẽ có ở dạng:
   - `https://zeusyxa-tech.github.io/geo-viet/`

### Cách 2 — dùng Git local
```bash
git init
git add .
git commit -m "Initial GEO site"
git branch -M main
git remote add origin https://github.com/zeusyxa-tech/geo-viet.git
git push -u origin main
```
Sau đó bật Pages như ở Cách 1.

Sau khi publish nên làm ngay
1. Thêm site vào **Google Search Console**
2. Submit `sitemap.xml`
3. Thêm site vào **Bing Webmaster Tools**
4. Submit `sitemap.xml`
5. Publish tiếp 5–10 bài long-tail đầu tiên
6. Cập nhật ngày sửa đổi mỗi khi refresh nội dung
7. (Tùy chọn) Ping IndexNow khi có URL mới để Bing crawl nhanh hơn. Xem `indexnow-setup.md` để biết key và endpoint.

## IndexNow
File key đang nằm ở root của repo:

```text
1fafe5e3047fae5502b4a3d3709aa581.txt
```

URL ping thủ công khi có bài mới (ví dụ):

```text
https://www.bing.com/indexnow?url=https%3A%2F%2Fzeusyxa-tech.github.io%2Fgeo-viet%2Fcach-len-chatgpt-search.html&key=1fafe5e3047fae5502b4a3d3709aa581&keyLocation=https%3A%2F%2Fzeusyxa-tech.github.io%2Fgeo-viet%2F1fafe5e3047fae5502b4a3d3709aa581.txt
```

Thay `FULL_URL` bằng URL đầy đủ của bài mới. Chi tiết xem `indexnow-setup.md`.

## Khi mua domain riêng
1. `geo-la-gi`
2. `cach-len-chatgpt-search`
3. `oai-searchbot-la-gi`
4. `llms-txt-co-can-khong`
5. `robots-txt-cho-ai-crawler`
6. `perplexity-citation-la-gi`
7. `seo-vs-geo-vs-aeo`
8. `cach-do-ai-visibility`
9. `google-ai-overviews-la-gi`
10. `schema-faq-cho-geo`

## Phases đã hoàn thành
- Phase 6 polish: homepage có section "Bắt đầu từ đâu" + "Những bài nên đọc trước".
- Internal linking audit: 13/13 bài content có "Đọc tiếp" / "Bài liên quan".
- Schema / metadata: Article + FAQPage chuẩn, `inLanguage=vi`, canonical đúng.
- Content roadmap: `NEXT_10_ARTICLES.md` với 10 bài tiếp theo, 3 bài ưu tiên cao.
- Internal linking audit: `INTERNAL_LINKING_AUDIT.md`.

## Files đã có
- `INTERNAL_LINKING_AUDIT.md` — audit internal linking toàn site.
- `NEXT_10_ARTICLES.md` — roadmap 10 bài tiếp theo.
- Phase 7: thêm 3 bài ưu tiên cao: `cach-kiem-tra-perplexity-citation.html`, `ga4-cho-site-geo-bao-cao.html`, `llms-txt-best-practice-2026.html`.

## GEO Growth Dashboard\n\nThe bilingual `growth-dashboard.html` and `en/growth-dashboard.html` pages check the published robots.txt and XML sitemap, and import search, analytics, and manually verified citation metrics from CSV. Imported data is stored in the current browser only. This static dashboard does not connect to private Google/Bing accounts, crawl external sites, or verify AI citations automatically.\n\n## GEO Audit Tool 2.0
Công cụ `audit.html` cho phép người dùng dán mã nguồn HTML hoặc tải file `.html` lên để kiểm tra title, meta description, canonical, heading, JSON-LD, alt ảnh, liên kết và chỉ thị noindex. Phân tích diễn ra ngay trong trình duyệt; công cụ không crawl URL hoặc toàn website.

## Analytics
Toàn bộ site hiện đang dùng <strong>Plausible analytics placeholder</strong>. Bạn có thể thay bằng GA4 measurement ID sau này nếu muốn.

File kế hoạch distribution đang nằm ở root: `DISTRIBUTION_PLAN.md`.

## Khi mua domain riêng
Sau này nếu bạn mua domain:
1. Tạo file `CNAME` chứa đúng domain của bạn, ví dụ:
   ```text
   geoviet.vn
   ```
2. Vào DNS nhà cung cấp domain và trỏ theo hướng dẫn GitHub Pages
3. Đổi lại các URL trong:
   - `index.html`
   - `checklist.html`
   - `tool.html`
   - `robots.txt`
   - `sitemap.xml`
   - `llms.txt`

## Mẹo tăng tốc tăng trưởng
- Viết answer-first, tránh mở bài dài
- Ưu tiên FAQ, checklist, comparison, tool nhỏ
- Dùng internal links dày giữa các trang cùng cụm chủ đề
- Giữ mỗi bài tập trung vào 1 intent chính
- Đừng spam bài AI mỏng

## Automatic search-engine discovery

When an HTML page is added or updated on the production `main` branch, the
`Notify IndexNow` workflow submits that changed page URL to the IndexNow
protocol. The workflow does not run for pull requests or feature-branch pushes.
It skips deleted files and reports the endpoint's HTTP response in GitHub Actions.

This is a notification mechanism for participating search engines, not a
guarantee of crawling, indexing, ranking, or traffic. Google does not use
IndexNow as its URL-submission mechanism; submit the XML sitemap in Google
Search Console and monitor indexing there. Bing Webmaster Tools can also be
used to inspect crawl and indexing status.

Workflow: `.github/workflows/indexnow-submit.yml`
Script: `scripts/submit-indexnow.mjs`

## Automated quality checks

GitHub Actions runs `scripts/validate-site.mjs` on pushes to `main` and `phase-1/global-foundation`, and on pull requests targeting `main`.

The validator checks:
- JSON syntax in every `application/ld+json` block.
- Local same-site links and referenced resources under the GitHub Pages project path.
- Presence of core site assets (`favicon.svg`, `logo.svg`, `og-image.png`, `sitemap.xml`, `robots.txt`, and `llms.txt`).
- Basic metadata presence (language, canonical URL, and title), reported as warnings.

Run it locally with Node.js 22 or later:

```bash
node scripts/validate-site.mjs
```

This is a static repository check. It does not fetch external URLs, validate rendered pages after GitHub Pages deployment, or guarantee search-engine indexing.
