// Polymarket Gamma API — public, no auth needed
// Fetches active markets for Elon tweet counts and crypto price events

const GAMMA_BASE = "https://gamma-api.polymarket.com";
const CLOB_BASE = "https://clob.polymarket.com";

export interface PolyMarket {
  id: string;
  slug: string;
  question: string;
  category: "elon" | "crypto" | "other";
  endDate: string;
  volume: number;
  liquidity: number;
  outcomes: Outcome[];
  closed: boolean;
  active: boolean;
}

export interface Outcome {
  name: string;
  price: number; // 0-1 probability
  volume: number;
}

const ELON_KEYWORDS = [
  "elon", "tweets", "posts", "x.com", "twitter", "musk",
];
const CRYPTO_KEYWORDS = [
  "bitcoin", "btc", "ethereum", "eth", "solana", "sol",
  "$100k", "$90k", "$80k", "$70k", "crypto",
];

function categorize(question: string): "elon" | "crypto" | "other" {
  const q = question.toLowerCase();
  if (ELON_KEYWORDS.some((k) => q.includes(k))) return "elon";
  if (CRYPTO_KEYWORDS.some((k) => q.includes(k))) return "crypto";
  return "other";
}

function parseOutcomes(market: Record<string, unknown>): Outcome[] {
  try {
    const outcomes = market.outcomes as string[];
    const prices = market.outcomePrices as string;

    if (typeof prices === "string") {
      const priceArr = JSON.parse(prices) as string[];
      return outcomes.map((name: string, i: number) => ({
        name,
        price: parseFloat(priceArr[i] || "0.5"),
        volume: 0,
      }));
    }
    // Fallback
    return [
      { name: "YES", price: parseFloat(market.bestAsk as string || "0.5"), volume: 0 },
      { name: "NO", price: 1 - parseFloat(market.bestAsk as string || "0.5"), volume: 0 },
    ];
  } catch {
    return [
      { name: "YES", price: 0.5, volume: 0 },
      { name: "NO", price: 0.5, volume: 0 },
    ];
  }
}

export async function searchMarkets(query: string, limit = 10): Promise<PolyMarket[]> {
  try {
    const encoded = encodeURIComponent(query);
    const url = `${GAMMA_BASE}/markets?closed=false&active=true&limit=${limit}&title=${encoded}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "PolyEdgeTracker/1.0" },
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error(`Gamma API ${res.status}`);
    const data = await res.json();
    return (data || []).map((m: Record<string, unknown>) => ({
      id: m.id as string,
      slug: m.slug as string,
      question: (m.question || m.title) as string,
      category: categorize((m.question || m.title) as string),
      endDate: m.endDate as string,
      volume: parseFloat(m.volume as string || "0"),
      liquidity: parseFloat(m.liquidity as string || "0"),
      outcomes: parseOutcomes(m),
      closed: m.closed as boolean || false,
      active: m.active as boolean || true,
    }));
  } catch (e) {
    console.error("Gamma search error:", e);
    return [];
  }
}

export async function getMarketBySlug(slug: string): Promise<PolyMarket | null> {
  try {
    const url = `${GAMMA_BASE}/markets?slug=${encodeURIComponent(slug)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "PolyEdgeTracker/1.0" },
      next: { revalidate: 30 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const m = Array.isArray(data) ? data[0] : data;
    if (!m) return null;
    return {
      id: m.id,
      slug: m.slug,
      question: m.question || m.title,
      category: categorize(m.question || m.title),
      endDate: m.endDate,
      volume: parseFloat(m.volume || "0"),
      liquidity: parseFloat(m.liquidity || "0"),
      outcomes: parseOutcomes(m),
      closed: m.closed || false,
      active: m.active || true,
    };
  } catch (e) {
    console.error("Gamma slug error:", e);
    return null;
  }
}

export async function getElonMarkets(): Promise<PolyMarket[]> {
  const [elonTweets, elonPosts] = await Promise.all([
    searchMarkets("elon musk tweets", 8),
    searchMarkets("elon musk posts", 8),
  ]);
  // Deduplicate by id
  const seen = new Set<string>();
  return [...elonTweets, ...elonPosts]
    .filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return m.category === "elon";
    })
    .sort((a, b) => b.volume - a.volume);
}

export async function getCryptoMarkets(): Promise<PolyMarket[]> {
  const [btc, sol, eth] = await Promise.all([
    searchMarkets("bitcoin price", 5),
    searchMarkets("solana price", 5),
    searchMarkets("ethereum price", 5),
  ]);
  return [...btc, ...sol, ...eth]
    .filter((m) => m.category === "crypto")
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 10);
}

// Calculate implied probability from price level and market odds
export interface EdgeSignal {
  market: PolyMarket;
  outcome: string;
  marketOdds: number;
  impliedOdds: number;
  edge: number; // marketOdds - impliedOdds (positive = market underpricing)
  confidence: "high" | "medium" | "low";
  signal: "buy" | "sell" | "hold";
  reason: string;
}

export function calculateEdge(
  market: PolyMarket,
  impliedProbability: number,
  outcomeName = "YES"
): EdgeSignal | null {
  const outcome = market.outcomes.find((o) => o.name === outcomeName);
  if (!outcome) return null;

  const edge = impliedProbability - outcome.price;
  const absEdge = Math.abs(edge);
  const confidence =
    absEdge > 0.15 ? "high" : absEdge > 0.08 ? "medium" : "low";
  const signal =
    edge > 0.05 ? "buy" : edge < -0.05 ? "sell" : "hold";

  return {
    market,
    outcome: outcomeName,
    marketOdds: outcome.price,
    impliedOdds: impliedProbability,
    edge,
    confidence,
    signal,
    reason: `Market prices ${outcomeName} at ${(outcome.price * 100).toFixed(1)}%, data implies ${(impliedProbability * 100).toFixed(1)}%`,
  };
}
