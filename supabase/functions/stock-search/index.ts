import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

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

    const { symbol, function: fn = 'QUOTE' } = await req.json();
    if (!symbol) {
      return new Response(JSON.stringify({ error: 'Symbol is required' }), { status: 400, headers: corsHeaders });
    }

    const yahooHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    };

    if (fn === 'SYMBOL_SEARCH') {
      // Use Yahoo Finance search endpoint
      const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=8&newsCount=0&enableFuzzyQuery=true&quotesQueryId=tss_match_phrase_query`;
      const response = await fetch(url, { headers: yahooHeaders });
      const data = await response.json();

      const results = (data.quotes || []).slice(0, 8).map((item: any) => ({
        symbol: item.symbol,
        name: item.shortname || item.longname || '',
        type: item.quoteType || '',
        region: item.exchange || '',
      }));
      return new Response(JSON.stringify({ suggestions: results }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } else {
      // Use Yahoo Finance v8 chart API (more reliable than v7 quote)
      const sym = symbol.toUpperCase();
      const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=1d&includePrePost=false`;
      const response = await fetch(url, { headers: yahooHeaders });
      const data = await response.json();

      const chartResult = data?.chart?.result?.[0];
      if (!chartResult) {
        // Try with Twelve Data as fallback
        const apiKey = Deno.env.get('TWELVE_DATA_API_KEY');
        if (apiKey) {
          return await fetchFromTwelveData(sym, apiKey, corsHeaders);
        }
        return new Response(JSON.stringify({ error: `No data found for "${sym}". Please check the symbol.` }), {
          status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const meta = chartResult.meta;
      const indicators = chartResult.indicators?.quote?.[0];
      
      const price = meta.regularMarketPrice ?? indicators?.close?.[indicators.close.length - 1];
      const prevClose = meta.chartPreviousClose ?? meta.previousClose;
      const open = indicators?.open?.[0] ?? price;
      const high = indicators?.high?.[0] ?? price;
      const low = indicators?.low?.[0] ?? price;

      if (price == null || isNaN(price)) {
        return new Response(JSON.stringify({ error: `No valid price data for "${sym}".` }), {
          status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const change = prevClose ? price - prevClose : 0;
      const changePercent = prevClose ? ((change / prevClose) * 100) : 0;
      const currency = (meta.currency || 'USD').toUpperCase();

      // Convert to INR if not already INR
      let conversionRate = 1;
      if (currency !== 'INR') {
        try {
          const fxResp = await fetch(`https://api.exchangerate-api.com/v4/latest/${currency}`);
          const fxData = await fxResp.json();
          if (fxData?.rates?.INR) conversionRate = fxData.rates.INR;
          else conversionRate = 83.5;
        } catch {
          conversionRate = currency === 'USD' ? 83.5 : 1;
        }
      }

      return new Response(JSON.stringify({
        quote: {
          symbol: meta.symbol || sym,
          name: meta.shortName || meta.longName || '',
          price: +(price * conversionRate).toFixed(2),
          open: +(open * conversionRate).toFixed(2),
          high: +(high * conversionRate).toFixed(2),
          low: +(low * conversionRate).toFixed(2),
          previousClose: +((prevClose ?? price) * conversionRate).toFixed(2),
          change: +(change * conversionRate).toFixed(2),
          changePercent: +changePercent.toFixed(2),
          currency: 'INR',
          originalCurrency: currency,
          exchangeRate: conversionRate,
          exchange: meta.exchangeName || meta.exchange || '',
        }
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function fetchFromTwelveData(symbol: string, apiKey: string, corsHeaders: Record<string, string>) {
  const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(symbol)}&apikey=${apiKey}`;
  const response = await fetch(url);
  const data = await response.json();

  if (data.status === 'error' || data.code) {
    return new Response(JSON.stringify({ error: data.message || `No data found for "${symbol}".` }), {
      status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const price = parseFloat(data.close);
  const prevClose = parseFloat(data.previous_close);
  if (isNaN(price)) {
    return new Response(JSON.stringify({ error: `No valid data for "${symbol}".` }), {
      status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const change = price - prevClose;
  const changePercent = prevClose !== 0 ? ((change / prevClose) * 100) : 0;
  const currency = (data.currency || 'USD').toUpperCase();

  let conversionRate = 1;
  if (currency !== 'INR') {
    try {
      const fxResp = await fetch(`https://api.exchangerate-api.com/v4/latest/${currency}`);
      const fxData = await fxResp.json();
      if (fxData?.rates?.INR) conversionRate = fxData.rates.INR;
      else conversionRate = 83.5;
    } catch {
      conversionRate = currency === 'USD' ? 83.5 : 1;
    }
  }

  return new Response(JSON.stringify({
    quote: {
      symbol: data.symbol || symbol,
      name: data.name || '',
      price: +(price * conversionRate).toFixed(2),
      open: +(parseFloat(data.open) * conversionRate).toFixed(2),
      high: +(parseFloat(data.high) * conversionRate).toFixed(2),
      low: +(parseFloat(data.low) * conversionRate).toFixed(2),
      previousClose: +(prevClose * conversionRate).toFixed(2),
      change: +(change * conversionRate).toFixed(2),
      changePercent: +changePercent.toFixed(2),
      currency: 'INR',
      originalCurrency: currency,
      exchangeRate: conversionRate,
      exchange: data.exchange || '',
    }
  }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
