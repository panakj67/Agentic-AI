import { useState, useEffect, useRef, useCallback } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { Search, TrendingUp, Newspaper, ExternalLink, ArrowUpRight, ArrowDownRight, Minus, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface StockQuote {
  symbol: string;
  open: string;
  high: string;
  low: string;
  price: string;
  volume: string;
  latestDay: string;
  previousClose: string;
  change: string;
  changePercent: string;
}

interface StockSuggestion {
  symbol: string;
  name: string;
  type: string;
  region: string;
}

interface NewsArticle {
  title: string;
  description: string;
  url: string;
  urlToImage: string | null;
  publishedAt: string;
  source: { name: string };
  author: string | null;
}

// Map known news sources to their brand logo URLs
const SOURCE_LOGO_MAP: Record<string, string> = {
  "CBS News": "https://logo.clearbit.com/cbsnews.com",
  "NBC News": "https://logo.clearbit.com/nbcnews.com",
  "CNN": "https://logo.clearbit.com/cnn.com",
  "BBC": "https://logo.clearbit.com/bbc.com",
  "BBC News": "https://logo.clearbit.com/bbc.com",
  "Reuters": "https://logo.clearbit.com/reuters.com",
  "The Verge": "https://logo.clearbit.com/theverge.com",
  "TechCrunch": "https://logo.clearbit.com/techcrunch.com",
  "CNBC": "https://logo.clearbit.com/cnbc.com",
  "Bloomberg": "https://logo.clearbit.com/bloomberg.com",
  "Wired": "https://logo.clearbit.com/wired.com",
  "The New York Times": "https://logo.clearbit.com/nytimes.com",
  "The Washington Post": "https://logo.clearbit.com/washingtonpost.com",
  "Fox News": "https://logo.clearbit.com/foxnews.com",
  "ABC News": "https://logo.clearbit.com/abcnews.go.com",
  "Associated Press": "https://logo.clearbit.com/apnews.com",
  "ESPN": "https://logo.clearbit.com/espn.com",
  "The Guardian": "https://logo.clearbit.com/theguardian.com",
  "Al Jazeera": "https://logo.clearbit.com/aljazeera.com",
  "NPR": "https://logo.clearbit.com/npr.org",
  "Forbes": "https://logo.clearbit.com/forbes.com",
  "The Wall Street Journal": "https://logo.clearbit.com/wsj.com",
  "Ars Technica": "https://logo.clearbit.com/arstechnica.com",
  "Engadget": "https://logo.clearbit.com/engadget.com",
  "Science Daily": "https://logo.clearbit.com/sciencedaily.com",
  "NASA": "https://logo.clearbit.com/nasa.gov",
  "The Hindu": "https://logo.clearbit.com/thehindu.com",
  "Times of India": "https://logo.clearbit.com/timesofindia.indiatimes.com",
  "NDTV": "https://logo.clearbit.com/ndtv.com",
  "India Today": "https://logo.clearbit.com/indiatoday.in",
  "Hindustan Times": "https://logo.clearbit.com/hindustantimes.com",
};

function getBrandLogo(sourceName: string): string {
  if (SOURCE_LOGO_MAP[sourceName]) return SOURCE_LOGO_MAP[sourceName];
  for (const [key, url] of Object.entries(SOURCE_LOGO_MAP)) {
    if (sourceName.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(sourceName.toLowerCase())) {
      return url;
    }
  }
  const cleaned = sourceName.toLowerCase().replace(/\s+/g, "").replace(/[^a-z0-9]/g, "");
  return `https://logo.clearbit.com/${cleaned}.com`;
}

// Summary cache: keyed by article URL
const summaryCache = new Map<string, string>();

export default function MarketPage() {
  const [symbol, setSymbol] = useState("");
  const [quote, setQuote] = useState<StockQuote | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<StockSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [newsQuery, setNewsQuery] = useState("");
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Summarization state
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [summary, setSummary] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const fetchSuggestions = useCallback(async (query: string) => {
    if (query.length < 1) { setSuggestions([]); return; }
    setSuggestionsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("stock-search", {
        body: { symbol: query, function: "SYMBOL_SEARCH" },
      });
      if (error) throw error;
      if (data?.error) { setSuggestions([]); return; }
      setSuggestions(data?.suggestions || []);
    } catch { setSuggestions([]); }
    finally { setSuggestionsLoading(false); }
  }, []);

  const handleSymbolChange = (value: string) => {
    setSymbol(value);
    setShowSuggestions(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(value.trim()), 400);
  };

  const searchStock = async (overrideSymbol?: string) => {
    const sym = (overrideSymbol || symbol).trim().toUpperCase();
    if (!sym) return;
    setStockLoading(true);
    setQuote(null);
    setShowSuggestions(false);
    try {
      const { data, error } = await supabase.functions.invoke("stock-search", { body: { symbol: sym } });
      if (error) throw error;
      if (data?.error) { toast.error(data.error); return; }
      const q = data?.quote;
      if (!q) { toast.error("No data found for that symbol"); return; }
      setQuote({
        symbol: q.symbol, open: String(q.open), high: String(q.high), low: String(q.low),
        price: String(q.price), volume: "",
        latestDay: q.timestamp ? new Date(q.timestamp * 1000).toLocaleDateString() : new Date().toLocaleDateString(),
        previousClose: String(q.previousClose), change: String(q.change), changePercent: `${q.changePercent}%`,
      });
    } catch (e: any) { toast.error(e.message || "Failed to fetch stock data"); }
    finally { setStockLoading(false); }
  };

  const searchNews = async (query?: string, category?: string) => {
    setNewsLoading(true);
    setArticles([]);
    setActiveCategory(category || null);
    try {
      const { data, error } = await supabase.functions.invoke("news-search", {
        body: category ? { category } : { query: query || "technology" },
      });
      if (error) throw error;
      if (data?.articles) setArticles(data.articles);
      else toast.error("No articles found");
    } catch (e: any) { toast.error(e.message || "Failed to fetch news"); }
    finally { setNewsLoading(false); }
  };

  const summarizeArticle = async (article: NewsArticle) => {
    setSelectedArticle(article);

    // Check cache first
    const cached = summaryCache.get(article.url);
    if (cached) {
      setSummary(cached);
      setSummaryLoading(false);
      return;
    }

    setSummary("");
    setSummaryLoading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { toast.error("Please log in"); setSummaryLoading(false); return; }

      const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          messages: [{
            role: "user",
            content: `Summarize this news article concisely. Provide 4-6 key bullet points covering the most important information. Be factual and precise.\n\nTitle: ${article.title}\nSource: ${article.source.name}\nDescription: ${article.description || "No description available"}\nURL: ${article.url}\n\nFormat your response as:\n**Summary**\nA 2-3 sentence overview.\n\n**Key Points**\n- Point 1\n- Point 2\n- Point 3\n- Point 4`,
          }],
          conversationId: "news-summary-" + Date.now(),
        }),
      });

      if (!resp.ok || !resp.body) throw new Error("Failed to get summary");

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });
        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") break;
          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) { fullText += content; setSummary(fullText); }
          } catch { textBuffer = line + "\n" + textBuffer; break; }
        }
      }

      // Cache the result
      if (fullText) summaryCache.set(article.url, fullText);
    } catch { toast.error("Failed to summarize article"); }
    finally { setSummaryLoading(false); }
  };

  const changeNum = quote ? parseFloat(quote.change) : 0;

  return (
    <DashboardLayout title="Market & News" subtitle="Search stock prices and browse latest news">
      <div className="relative">
        <div className="relative z-10 space-y-4 md:space-y-6">
          <Tabs defaultValue="stocks" className="space-y-4">
            <TabsList className="bg-card/70 border border-border/60 backdrop-blur-md shadow-sm">
              <TabsTrigger value="stocks" className="gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all">
                <TrendingUp className="h-4 w-4" /> Stocks
              </TabsTrigger>
              <TabsTrigger value="news" className="gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all">
                <Newspaper className="h-4 w-4" /> News
              </TabsTrigger>
            </TabsList>

            {/* STOCKS TAB */}
            <TabsContent value="stocks" className="space-y-4">
              <div className="flex gap-2" ref={suggestionsRef}>
                <div className="relative max-w-sm w-full">
                  <Input
                    placeholder="Search stocks (e.g. AAPL, Tesla, Microsoft)"
                    value={symbol}
                    onChange={(e) => handleSymbolChange(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { setShowSuggestions(false); searchStock(); } }}
                    onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                    className="transition-shadow focus:shadow-md"
                  />
                  {showSuggestions && (suggestions.length > 0 || suggestionsLoading) && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg border bg-popover text-popover-foreground shadow-lg overflow-hidden max-h-80 overflow-y-auto animate-in fade-in-0 slide-in-from-top-2 duration-200">
                      {suggestionsLoading && suggestions.length === 0 ? (
                        <div className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching...
                        </div>
                      ) : (
                        suggestions.map((s) => (
                          <button
                            key={s.symbol}
                            className="w-full text-left px-3 py-2.5 hover:bg-accent transition-colors flex items-center justify-between gap-2"
                            onClick={() => { setSymbol(s.symbol); setShowSuggestions(false); setSuggestions([]); searchStock(s.symbol); }}
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-semibold text-sm text-foreground">{s.symbol}</span>
                              <span className="text-xs text-muted-foreground truncate">{s.name}</span>
                            </div>
                            <Badge variant="outline" className="text-[10px] shrink-0">{s.region}</Badge>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
                <Button onClick={() => searchStock()} disabled={stockLoading || !symbol.trim()} className="transition-transform active:scale-95">
                  <Search className="h-4 w-4 mr-1.5" /> Search
                </Button>
              </div>

            {stockLoading && (
              <Card className="overflow-hidden">
                <CardContent className="p-6 space-y-3">
                  <Skeleton className="h-8 w-40" />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
                  </div>
                </CardContent>
              </Card>
            )}

            {quote && (
              <Card className="overflow-hidden border-primary/20 shadow-lg animate-in fade-in-0 slide-in-from-bottom-4 duration-300">
                <div className="h-1.5 bg-gradient-to-r from-primary via-primary/60 to-primary/20" />
                <CardHeader className="pb-4 pt-6 px-6">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Stock Quote</p>
                      <CardTitle className="text-3xl sm:text-4xl font-semibold mt-1">{quote.symbol}</CardTitle>
                      <CardDescription className="text-sm mt-1">Last trading day: {quote.latestDay}</CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-3xl sm:text-4xl font-semibold text-foreground">
                        ₹{parseFloat(quote.price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <Badge variant={changeNum > 0 ? "default" : changeNum < 0 ? "destructive" : "secondary"} className="text-sm px-3 py-1.5">
                        {changeNum > 0 ? <ArrowUpRight className="h-3.5 w-3.5 mr-1" /> : changeNum < 0 ? <ArrowDownRight className="h-3.5 w-3.5 mr-1" /> : <Minus className="h-3.5 w-3.5 mr-1" />}
                        {quote.changePercent}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="px-6 pb-6">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {[
                      { label: "Open", value: `₹${parseFloat(quote.open).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
                      { label: "High", value: `₹${parseFloat(quote.high).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
                      { label: "Low", value: `₹${parseFloat(quote.low).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
                      { label: "Prev Close", value: `₹${parseFloat(quote.previousClose).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
                      { label: "Change", value: `₹${parseFloat(quote.change).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl border bg-accent/25 p-4 hover:bg-accent/40 transition-colors">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">{item.label}</p>
                        <p className="text-base font-semibold text-foreground mt-1">{item.value}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {!quote && !stockLoading && (
              <Card className="border-dashed">
                <CardContent className="p-8 sm:p-12 text-center">
                  <TrendingUp className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                  <p className="text-muted-foreground">Enter a stock symbol above to get real-time price data</p>
                </CardContent>
              </Card>
            )}
            </TabsContent>

            {/* NEWS TAB */}
            <TabsContent value="news" className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  placeholder="Search news (e.g. AI, crypto, Tesla)"
                  value={newsQuery}
                  onChange={(e) => setNewsQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && searchNews(newsQuery)}
                  className="max-w-sm transition-shadow focus:shadow-md"
                />
                <Button onClick={() => searchNews(newsQuery)} disabled={newsLoading} className="transition-transform active:scale-95">
                  <Search className="h-4 w-4 mr-1.5" /> Search
                </Button>
              </div>

            <div className="flex flex-wrap gap-2">
              {["business", "technology", "science", "health", "sports", "entertainment"].map((cat) => (
                <Badge
                  key={cat}
                  variant={activeCategory === cat ? "default" : "outline"}
                  className="cursor-pointer capitalize hover:scale-105 transition-transform active:scale-95"
                  onClick={() => searchNews(undefined, cat)}
                >
                  {cat}
                </Badge>
              ))}
            </div>

            {newsLoading && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[...Array(6)].map((_, i) => (
                  <Card key={i} className="overflow-hidden">
                    <Skeleton className="h-40 w-full" />
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-5 w-20 rounded-full" />
                        <Skeleton className="h-3 w-16" />
                      </div>
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-2/3" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {articles.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {articles.map((article, i) => (
                  <Card
                    key={i}
                    className="overflow-hidden group cursor-pointer border-transparent hover:border-primary/30 hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
                    onClick={() => summarizeArticle(article)}
                  >
                    <div className="relative overflow-hidden">
                      {article.urlToImage ? (
                        <img
                          src={article.urlToImage}
                          alt={article.title}
                          className="w-full h-40 object-cover bg-muted transition-transform duration-500 group-hover:scale-105"
                          onError={(e) => {
                            const brandLogo = getBrandLogo(article.source.name);
                            if (!e.currentTarget.dataset.triedBrand) {
                              e.currentTarget.dataset.triedBrand = "true";
                              e.currentTarget.className = "w-full h-40 object-contain bg-muted p-8 transition-transform duration-500 group-hover:scale-105";
                              e.currentTarget.src = brandLogo;
                            } else {
                              e.currentTarget.src = "/news-fallback.svg";
                              e.currentTarget.className = "w-full h-40 object-cover bg-muted transition-transform duration-500 group-hover:scale-105";
                            }
                          }}
                        />
                      ) : (
                        <div className="w-full h-40 bg-gradient-to-br from-muted to-muted/50 flex items-center justify-center p-6">
                          <img
                            src={getBrandLogo(article.source.name)}
                            alt={article.source.name}
                            className="max-h-16 max-w-[50%] object-contain opacity-60 group-hover:opacity-90 transition-opacity duration-300"
                            onError={(e) => {
                              e.currentTarget.src = "/news-fallback.svg";
                              e.currentTarget.className = "w-full h-full object-cover";
                              (e.currentTarget.parentElement as HTMLElement).className = "w-full h-40 bg-muted";
                            }}
                          />
                        </div>
                      )}
                      {/* Cached indicator */}
                      {summaryCache.has(article.url) && (
                        <div className="absolute top-2 right-2">
                          <Badge variant="secondary" className="text-[10px] bg-background/80 backdrop-blur-sm">
                            <Sparkles className="h-2.5 w-2.5 mr-1" /> Summarized
                          </Badge>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-center pb-3">
                        <span className="flex items-center gap-1.5 text-xs font-medium text-foreground bg-background/90 backdrop-blur-sm rounded-full px-3 py-1.5 shadow-sm">
                          <Sparkles className="h-3 w-3 text-primary" />
                          {summaryCache.has(article.url) ? "View summary" : "Click to summarize"}
                        </span>
                      </div>
                    </div>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary" className="text-[10px] shrink-0">{article.source.name}</Badge>
                        <span className="text-[10px] text-muted-foreground truncate">
                          {new Date(article.publishedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <h3 className="font-semibold text-sm text-foreground line-clamp-2 leading-snug group-hover:text-primary transition-colors duration-200">
                        {article.title}
                      </h3>
                      {article.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{article.description}</p>
                      )}
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1 font-medium"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Read full article <ExternalLink className="h-3 w-3" />
                      </a>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {articles.length === 0 && !newsLoading && (
              <Card className="border-dashed">
                <CardContent className="p-8 sm:p-12 text-center">
                  <Newspaper className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                  <p className="text-muted-foreground">Search for news or click a category above</p>
                </CardContent>
              </Card>
            )}
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Summary Dialog */}
      <Dialog open={!!selectedArticle} onOpenChange={(open) => !open && setSelectedArticle(null)}>
        <DialogContent className="summary-dialog sm:max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="shrink-0 h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-lg shadow-primary/20">
                <Sparkles className="h-4.5 w-4.5 text-primary-foreground" />
              </div>
              <div className="space-y-1.5 min-w-0">
                <DialogTitle className="text-base leading-snug line-clamp-2">
                  {selectedArticle?.title}
                </DialogTitle>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary" className="text-xs">{selectedArticle?.source.name}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {selectedArticle && new Date(selectedArticle.publishedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-1 scrollbar-thin">
            {selectedArticle?.urlToImage && (
              <img
                src={selectedArticle.urlToImage}
                alt={selectedArticle.title}
                className="w-full h-44 object-cover rounded-xl mb-4"
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
              />
            )}

            {summaryLoading && !summary ? (
              <div className="space-y-3 py-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>Generating AI summary...</span>
                </div>
                <div className="space-y-2.5">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-4/6" />
                  <div className="h-3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-5/6" />
                </div>
              </div>
            ) : summary ? (
              <div className="summary-content">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    strong: ({ children }) => {
                      const text = (Array.isArray(children) ? children : [children])
                        .map((child) => (typeof child === "string" ? child : ""))
                        .join("")
                        .trim()
                        .toLowerCase();
                      if (text.includes("key points")) {
                        return <strong className="summary-key">{children}</strong>;
                      }
                      return <strong>{children}</strong>;
                    },
                  }}
                >
                  {summary}
                </ReactMarkdown>
              </div>
            ) : null}
          </div>

          <div className="pt-3 border-t flex items-center justify-between">
            <a
              href={selectedArticle?.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-medium"
            >
              Read full article <ExternalLink className="h-3 w-3" />
            </a>
            <Button variant="outline" size="sm" onClick={() => setSelectedArticle(null)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
