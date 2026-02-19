// CoinGecko Free API — no key required
// Rate limit: 30 req/min

const COINGECKO_BASE = "https://api.coingecko.com/api/v3";

export interface CryptoPrice {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  price_change_24h: number;
  price_change_percentage_24h: number;
  high_24h: number;
  low_24h: number;
  market_cap: number;
  volume_24h: number;
  last_updated: string;
}

export interface AlertLevel {
  price: number;
  label: string;
  direction: "above" | "below";
  active: boolean;
}

// Polymarket-relevant price levels
export const ALERT_LEVELS: Record<string, AlertLevel[]> = {
  bitcoin: [
    { price: 100000, label: "BTC $100K", direction: "above", active: true },
    { price: 95000, label: "BTC $95K", direction: "below", active: true },
    { price: 90000, label: "BTC $90K", direction: "below", active: true },
    { price: 80000, label: "BTC $80K", direction: "below", active: true },
    { price: 70000, label: "BTC $70K", direction: "below", active: true },
  ],
  ethereum: [
    { price: 3500, label: "ETH $3.5K", direction: "above", active: true },
    { price: 3000, label: "ETH $3K", direction: "below", active: true },
    { price: 2500, label: "ETH $2.5K", direction: "below", active: true },
  ],
  solana: [
    { price: 200, label: "SOL $200", direction: "above", active: true },
    { price: 150, label: "SOL $150", direction: "below", active: true },
    { price: 100, label: "SOL $100", direction: "below", active: true },
    { price: 70, label: "SOL $70", direction: "below", active: true },
  ],
};

export async function getCryptoPrices(): Promise<CryptoPrice[]> {
  const ids = "bitcoin,ethereum,solana";
  const url = `${COINGECKO_BASE}/coins/markets?vs_currency=usd&ids=${ids}&order=market_cap_desc&per_page=10&page=1&sparkline=false&price_change_percentage=24h`;

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 60 }, // Cache 60s
    });
    if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
    const data = await res.json();
    return data.map((c: Record<string, unknown>) => ({
      id: c.id,
      symbol: (c.symbol as string).toUpperCase(),
      name: c.name,
      current_price: c.current_price,
      price_change_24h: c.price_change_24h,
      price_change_percentage_24h: c.price_change_percentage_24h,
      high_24h: c.high_24h,
      low_24h: c.low_24h,
      market_cap: c.market_cap,
      volume_24h: c.total_volume,
      last_updated: c.last_updated,
    }));
  } catch (e) {
    console.error("CoinGecko error:", e);
    return [];
  }
}

export function checkAlerts(prices: CryptoPrice[]): {
  coin: string;
  level: AlertLevel;
  currentPrice: number;
}[] {
  const triggered = [];
  for (const price of prices) {
    const levels = ALERT_LEVELS[price.id] || [];
    for (const level of levels) {
      if (level.active) {
        if (level.direction === "above" && price.current_price >= level.price) {
          triggered.push({ coin: price.symbol, level, currentPrice: price.current_price });
        } else if (level.direction === "below" && price.current_price <= level.price) {
          triggered.push({ coin: price.symbol, level, currentPrice: price.current_price });
        }
      }
    }
  }
  return triggered;
}
