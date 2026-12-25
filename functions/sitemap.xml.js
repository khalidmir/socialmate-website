// Dynamic XML sitemap for socialmate.org.
// Core pages come from STATIC_PAGES. Blog posts are read from blog-posts.json,
// so new entries appear without editing this file. Only list slugs that have a
// matching /blog/<slug>.html file. Job openings live on /careers (no per-job pages).
// If a data file cannot be read, the sitemap still serves the core pages.

const SITE = 'https://socialmate.org';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const STATIC_PAGES = [
  { loc: '/', priority: '1.0', changefreq: 'weekly', lastmod: '2026-12-25' },
  { loc: '/events', priority: '0.95', changefreq: 'weekly', lastmod: '2026-12-25' },
  { loc: '/networking', priority: '0.9', changefreq: 'monthly', lastmod: '2026-12-25' },
  { loc: '/services', priority: '0.9', changefreq: 'monthly', lastmod: '2026-12-25' },
  { loc: '/blog', priority: '0.8', changefreq: 'weekly', lastmod: '2026-12-25' },
  { loc: '/careers', priority: '0.7', changefreq: 'weekly', lastmod: '2026-12-25' },
  { loc: '/about', priority: '0.8', changefreq: 'monthly', lastmod: '2026-12-25' },
  { loc: '/contact', priority: '0.8', changefreq: 'monthly', lastmod: '2026-12-25' },
  { loc: '/privacy', priority: '0.3', changefreq: 'yearly', lastmod: '2026-12-25' },
  { loc: '/terms', priority: '0.3', changefreq: 'yearly', lastmod: '2026-12-25' },
  { loc: '/cookies', priority: '0.3', changefreq: 'yearly', lastmod: '2026-12-25' },
  { loc: '/refund-policy', priority: '0.3', changefreq: 'yearly', lastmod: '2026-12-25' }
];

// Reads a static data file from the same deployment. Uses the assets binding when
// present, so the request never leaves Cloudflare.
async function readDataFile(context, path) {
  const url = new URL(path, context.request.url);
  const response = context.env.ASSETS
    ? await context.env.ASSETS.fetch(url)
    : await fetch(url);
  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}`);
  }
  return response.json();
}

// Keeps only valid YYYY-MM-DD dates, so a bad data entry cannot break the XML.
function safeDate(value, fallback) {
  return typeof value === 'string' && DATE_PATTERN.test(value) ? value : fallback;
}

// Data files store the flag as the string 'True' or 'False', so compare the text.
function isFeatured(value) {
  return value === true || String(value).toLowerCase() === 'true';
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function blogEntries(posts) {
  return posts
    .filter(post => post && post.slug)
    .map(post => ({
      loc: `/blog/${post.slug}`,
      priority: isFeatured(post.featured) ? '0.85' : '0.75',
      changefreq: 'monthly',
      lastmod: safeDate(post.date, '2026-10-01')
    }));
}

function renderXml(entries) {
  const urls = entries.map(entry => `  <url>
    <loc>${escapeXml(SITE + entry.loc)}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;
}

export async function onRequest(context) {
  const [postsResult] = await Promise.allSettled([
    readDataFile(context, '/blog-posts.json')
  ]);

  const entries = [...STATIC_PAGES];

  if (postsResult.status === 'fulfilled' && Array.isArray(postsResult.value)) {
    entries.push(...blogEntries(postsResult.value));
  } else {
    console.error('Sitemap: blog data unavailable', postsResult.reason);
  }

  return new Response(renderXml(entries), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600'
    }
  });
}
