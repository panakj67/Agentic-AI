import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const RSS_SOURCES: Record<string, { name: string; url: string }[]> = {
  general: [
    { name: "Google News", url: "https://news.google.com/rss?hl=en&gl=US&ceid=US:en" },
    { name: "BBC News", url: "https://feeds.bbci.co.uk/news/rss.xml" },
    { name: "Reuters", url: "https://www.reutersagency.com/feed/?best-topics=business-finance&post_type=best" },
  ],
  technology: [
    { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
    { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
    { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" },
    { name: "Wired", url: "https://www.wired.com/feed/rss" },
    { name: "Google News Tech", url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGRqTVhZU0FtVnVHZ0pWVXlnQVAB?hl=en&gl=US&ceid=US:en" },
  ],
  business: [
    { name: "MarketWatch", url: "https://feeds.marketwatch.com/marketwatch/topstories/" },
    { name: "CNBC", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
    { name: "Yahoo Finance", url: "https://finance.yahoo.com/rss/" },
    { name: "Bloomberg", url: "https://feeds.bloomberg.com/markets/news.rss" },
    { name: "Google News Business", url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtVnVHZ0pWVXlnQVAB?hl=en&gl=US&ceid=US:en" },
  ],
  science: [
    { name: "Science Daily", url: "https://www.sciencedaily.com/rss/all.xml" },
    { name: "NASA", url: "https://www.nasa.gov/rss/dyn/breaking_news.rss" },
    { name: "Google News Science", url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFp0Y1RjU0FtVnVHZ0pWVXlnQVAB?hl=en&gl=US&ceid=US:en" },
  ],
  health: [
    { name: "Medical News Today", url: "https://www.medicalnewstoday.com/newsrss.xml" },
    { name: "Google News Health", url: "https://news.google.com/rss/topics/CAAqIQgKIhtDQkFTRGdvSUwyMHZNR3QwTlRFU0FtVnVLQUFQAQ?hl=en&gl=US&ceid=US:en" },
  ],
  sports: [
    { name: "ESPN", url: "https://www.espn.com/espn/rss/news" },
    { name: "Google News Sports", url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFp1ZEdvU0FtVnVHZ0pWVXlnQVAB?hl=en&gl=US&ceid=US:en" },
  ],
  entertainment: [
    { name: "Variety", url: "https://variety.com/feed/" },
    { name: "Google News Entertainment", url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNREpxYW5RU0FtVnVHZ0pWVXlnQVAB?hl=en&gl=US&ceid=US:en" },
  ],
};

interface ParsedArticle {
  title: string;
  description: string | null;
  url: string;
  urlToImage: string | null;
  publishedAt: string;
  source: { name: string };
  author: string | null;
}

function extractTag(xml: string, tag: string): string {
  const cdataRegex = new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, "i");
  const cdataMatch = xml.match(cdataRegex);
  if (cdataMatch) return cdataMatch[1].trim();

  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const match = xml.match(regex);
  return match ? match[1].trim() : "";
}

function extractAllAttrs(xml: string, tag: string, attr: string): string[] {
  const regex = new RegExp(`<${tag}[^>]*${attr}=["']([^"']+)["']`, "gi");
  const results: string[] = [];
  let m;
  while ((m = regex.exec(xml)) !== null) {
    results.push(m[1]);
  }
  return results;
}

function extractAttr(xml: string, tag: string, attr: string): string {
  const results = extractAllAttrs(xml, tag, attr);
  return results[0] || "";
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#\d+;/g, "")
    .trim();
}

function extractImage(itemXml: string): string | null {
  // 1. media:content url
  let image = extractAttr(itemXml, "media:content", "url");
  if (image && isImageUrl(image)) return image;

  // 2. media:thumbnail url
  image = extractAttr(itemXml, "media:thumbnail", "url");
  if (image && isImageUrl(image)) return image;

  // 3. All media:content urls (some feeds have multiple)
  const mediaUrls = extractAllAttrs(itemXml, "media:content", "url");
  for (const u of mediaUrls) {
    if (isImageUrl(u)) return u;
  }

  // 4. enclosure with image type
  const enclosureMatch = itemXml.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*/i);
  if (enclosureMatch) {
    const url = enclosureMatch[1];
    if (isImageUrl(url) || enclosureMatch[0].includes("image")) return url;
  }

  // 5. <image> tag inside item (some Atom feeds)
  const imageTag = extractTag(itemXml, "image");
  if (imageTag && imageTag.startsWith("http")) return imageTag;

  // 6. img src from description/content HTML
  const descHtml = extractTag(itemXml, "description") || extractTag(itemXml, "summary") || extractTag(itemXml, "content:encoded") || extractTag(itemXml, "content") || "";
  const imgMatch = descHtml.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch && isImageUrl(imgMatch[1])) return imgMatch[1];

  // 7. og:image style url in any attribute
  const ogMatch = itemXml.match(/url=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp|gif)[^"']*)/i);
  if (ogMatch) return ogMatch[1];

  return null;
}

function isImageUrl(url: string): boolean {
  if (!url || !url.startsWith("http")) return false;
  const lower = url.toLowerCase();
  return lower.includes("image") || lower.includes("img") || lower.includes("photo") ||
    /\.(jpg|jpeg|png|webp|gif|svg)(\?|$)/i.test(lower) ||
    lower.includes("wp-content") || lower.includes("media") || lower.includes("cdn") ||
    lower.includes("thumbnail") || lower.includes("thumb");
}

async function fetchOgImage(url: string): Promise<string | null> {
  if (!url || !url.startsWith("http")) return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
      signal: controller.signal,
      redirect: 'follow',
    });
    clearTimeout(timeout);
    if (!resp.ok) { await resp.text(); return null; }
    // Only read first 50KB to find og:image
    const reader = resp.body?.getReader();
    if (!reader) return null;
    let html = "";
    const decoder = new TextDecoder();
    while (html.length < 50000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
    }
    reader.cancel();

    const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    if (ogMatch) return ogMatch[1];

    const twitterMatch = html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);
    if (twitterMatch) return twitterMatch[1];

    return null;
  } catch {
    return null;
  }
}

function parseRSSItems(xml: string, sourceName: string): ParsedArticle[] {
  const articles: ParsedArticle[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>|<entry>([\s\S]*?)<\/entry>/gi;
  let match;

  while ((match = itemRegex.exec(xml)) !== null && articles.length < 15) {
    const itemXml = match[1] || match[2];
    if (!itemXml) continue;

    let title = extractTag(itemXml, "title");
    if (!title) continue;
    // Strip any HTML/anchor tags from title
    title = stripHtml(title);

    // Get link
    let link = extractTag(itemXml, "link");
    // If link contains HTML, extract href
    if (link && link.includes("<")) {
      const hrefMatch = link.match(/href=["']([^"']+)["']/i);
      if (hrefMatch) link = hrefMatch[1];
      else link = stripHtml(link);
    }
    if (!link) link = extractAttr(itemXml, "link", "href");
    if (!link) {
      const guidMatch = itemXml.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i);
      if (guidMatch && guidMatch[1].trim().startsWith("http")) link = guidMatch[1].trim();
    }

    // For Google News: try to follow redirect to get actual URL
    // Google News links format: https://news.google.com/rss/articles/...
    // The <source url="..."> has the original publisher URL
    const isGoogleNews = link && link.includes("news.google.com");
    if (isGoogleNews) {
      const sourceUrl = extractAttr(itemXml, "source", "url");
      if (sourceUrl && sourceUrl.startsWith("http")) {
        link = sourceUrl;
      }
    }

    const pubDate = extractTag(itemXml, "pubDate") || extractTag(itemXml, "published") || extractTag(itemXml, "updated") || "";
    
    // For source name, strip HTML
    let itemSource = extractTag(itemXml, "source") || sourceName;
    itemSource = stripHtml(itemSource);

    let description = extractTag(itemXml, "description") || extractTag(itemXml, "summary") || extractTag(itemXml, "content:encoded") || extractTag(itemXml, "content") || "";

    // Extract image from RSS data
    const image = extractImage(itemXml);

    // Clean description
    if (description) {
      description = stripHtml(description);
      if (description.length > 300) description = description.substring(0, 300) + "...";
    }

    let parsedDate: string;
    try {
      parsedDate = pubDate ? new Date(pubDate).toISOString() : new Date().toISOString();
    } catch {
      parsedDate = new Date().toISOString();
    }

    articles.push({
      title,
      description: description || null,
      url: link,
      urlToImage: image,
      publishedAt: parsedDate,
      source: { name: itemSource },
      author: null,
    });
  }

  return articles;
}

async function fetchFeed(feedUrl: string, sourceName: string): Promise<ParsedArticle[]> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(feedUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsAggregator/1.0)' },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!resp.ok) {
      await resp.text();
      return [];
    }
    const xml = await resp.text();
    return parseRSSItems(xml, sourceName);
  } catch {
    return [];
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const { query, category } = await req.json();

    let feeds: { name: string; url: string }[] = [];

    if (category && RSS_SOURCES[category]) {
      feeds = RSS_SOURCES[category];
    } else if (query) {
      feeds = [
        { name: "Google News", url: `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en&gl=US&ceid=US:en` },
      ];
    } else {
      feeds = RSS_SOURCES.general;
    }

    const feedResults = await Promise.all(
      feeds.map(f => fetchFeed(f.url, f.name))
    );

    let articles = feedResults.flat();

    // Sort by date descending
    articles.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    // Deduplicate
    const seen = new Set<string>();
    articles = articles.filter(a => {
      const key = a.title.toLowerCase().substring(0, 60);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    articles = articles.slice(0, 20);

    // For articles missing images, try fetching OG image from the article URL (top 8 only to stay fast)
    const missingImageArticles = articles.filter(a => !a.urlToImage).slice(0, 8);
    if (missingImageArticles.length > 0) {
      const ogResults = await Promise.all(
        missingImageArticles.map(a => fetchOgImage(a.url))
      );
      let idx = 0;
      for (const article of missingImageArticles) {
        if (ogResults[idx]) {
          article.urlToImage = ogResults[idx];
        }
        idx++;
      }
    }

    return new Response(JSON.stringify({ articles, totalResults: articles.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
