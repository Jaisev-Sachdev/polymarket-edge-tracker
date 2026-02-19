// Polymarket Gamma API — public, no auth needed
// Fetch active markets relevant to Elon tweet counts and crypto prices

const GAMMA_BASE = "https://gamma-api.polymarket.com";

export interface PolyMarket {
  id: string;
  slug: string;
  question: string;
  category: "elon" | "crypto" | "other";
  endDate: string;
  volume: number;
  outcomes: Outcome[];
  closed: boolean;
  active: boolean;
}

export interface Outcome {
  name: string;
  price: number; // 0-1 probability
}

function parseOutcomes(market: Record<string, unknown>): Outcome[] {
  try {
    const names: string[] = JSON.parse(market.outcomes as string || '["Yes","No"]');
    const prices: string[] = JSON.parse(market.outcomePrices as string || '[0.5,0.5]');
    return names.map((name, i) => ({
      name,
      price: parseFloat(prices[i] || "0.5"),
    }));
  } catch {
    return [
      { name: "Yes", price: 0.5 },
      { name: "No", price: 0.5 },
    ];
  }
}

const ELON_PATTERNS = [
  /elon musk.*(post|tweet)/i,
  /(post|tweet).*elon musk/i,
];

const CRYPTO_PATTERNS = [
  /price of (bitcoin|solana|ethereum)/i,
  /(bitcoin|btc|solana|sol|ethereum|eth).*(above|below|reach|price|between)/i,
  /(above|below|reach).*(bitcoin|btc|solana|sol|ethereum|eth)/i,
];

function categorize(question: string): "elon" | "crypto" | "other" {
  if (ELON_PATTERNS.some((re) => re.test(question))) return "elon";
  if (CRYPTO_PATTERNS.some((re) => re.test(question))) return "crypto";
  return "other";
}

// Fetch top markets by volume (the Gamma API title search param doesn't work for filtering)
async function fetchTopMarkets(limit = 300): Promise<PolyMarket[]> {
  const url = `${GAMMA_BASE}/markets?limit=${limit}&closed=false&active=true&order=volume&ascending=false`;
  const res = await fetch(url, {
    headers: { "User-Agent": "PolyEdgeTracker/1.0" },
    next: { revalidate: 60 },
  });
  if (!res.ok) throw new Error(`Gamma API ${res.status}`);
  const data: Record<string, unknown>[] = await res.json();

  return data.map((m) => ({
    id: m.id as string,
    slug: m.slug as string,
    question: (m.question || m.title) as string,
    category: categorize((m.question || m.title) as string),
    endDate: m.endDate as string,
    volume: parseFloat(m.volume as string || "0"),
    outcomes: parseOutcomes(m),
    closed: (m.closed as boolean) || false,
    active: (m.active as boolean) !== false,
  }));
}

// Cache markets for the session
let _cachedMarkets: PolyMarket[] | null = null;
let _cacheTime = 0;

async function getMarkets(): Promise<PolyMarket[]> {
  const now = Date.now();
  if (_cachedMarkets && now - _cacheTime < 90000) return _cachedMarkets;
  _cachedMarkets = await fetchTopMarkets(300);
  _cacheTime = now;
  return _cachedMarkets;
}

export async function getElonMarkets(): Promise<PolyMarket[]> {
  const all = await getMarkets();
  const now = new Date();
  return all
    .filter((m) => m.category === "elon" && new Date(m.endDate) > now)
    .sort((a, b) => b.volume - a.volume);
}

export async function getCryptoMarkets(): Promise<PolyMarket[]> {
  const all = await getMarkets();
  const now = new Date();
  return all
    .filter((m) => m.category === "crypto" && new Date(m.endDate) > now)
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 15);
}

// ── Edge Calculation ──────────────────────────────────────────────────────────

export interface EdgeSignal {
  market: PolyMarket;
  outcome: string;
  marketOdds: number;
  impliedOdds: number;
  edge: number; // positive = market underpricing YES, buy opportunity
  confidence: "high" | "medium" | "low";
  signal: "buy" | "sell" | "hold";
  reason: string;
}

export function calculateEdge(
  market: PolyMarket,
  impliedProbability: number,
  outcomeName = "Yes"
): EdgeSignal | null {
  const outcome = market.outcomes.find(
    (o) => o.name.toLowerCase() === outcomeName.toLowerCase()
  ) || market.outcomes[0];

  if (!outcome) return null;

  const edge = impliedProbability - outcome.price;
  const absEdge = Math.abs(edge);
  const confidence: "high" | "medium" | "low" =
    absEdge > 0.15 ? "high" : absEdge > 0.07 ? "medium" : "low";
  const signal: "buy" | "sell" | "hold" =
    edge > 0.05 ? "buy" : edge < -0.05 ? "sell" : "hold";

  return {
    market,
    outcome: outcome.name,
    marketOdds: outcome.price,
    impliedOdds: impliedProbability,
    edge,
    confidence,
    signal,
    reason: `Market prices ${outcome.name} at ${(outcome.price * 100).toFixed(1)}%, data implies ${(impliedProbability * 100).toFixed(1)}%`,
  };
}
