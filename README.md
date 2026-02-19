# ⚡ Polymarket Edge Tracker

Real-time dashboard for finding trading edges on Polymarket — tracks Elon Musk tweet counts vs market odds, and crypto price levels vs binary markets.

## What It Does

### 🐦 Elon Tweet Counter
- Pulls live tweet/post counts from **XTracker** (public API, no auth needed)
- Tracks active counting periods for Polymarket "How many tweets will Elon post?" markets
- Projects final count based on current run rate
- Shows: current count, run rate (posts/hr), projected final, time remaining

### 📊 Crypto Price Monitor
- Live BTC, ETH, SOL prices from **CoinGecko** free API
- 24h change, daily high/low
- Configurable alert levels for Polymarket-relevant price thresholds
- Highlights when price crosses levels relevant to active markets

### 🎯 Active Markets
- Fetches live Polymarket odds via **Gamma API** (no auth needed)
- Tabs: Elon tweet markets | Crypto price markets
- Shows YES/NO prices, volume, time remaining

### ⚡ Edge Signals
- Compares statistical probability (from real data) vs market odds
- **Elon tweets**: uses XTracker run rate → projected count → probability per bracket
- **Crypto**: uses log-normal price model → probability of hitting target in remaining time
- Signals: BUY (market underpriced), SELL (market overpriced), or HOLD
- Confidence: HIGH (>15% edge), MEDIUM (8-15% edge)

## Tech Stack

- **Next.js 14** (App Router, Edge Runtime for API routes)
- **TypeScript** throughout
- **Tailwind CSS** for dark terminal-style UI
- **Zero database** — all live API calls with Next.js cache
- **Zero paid APIs** — XTracker, CoinGecko, Polymarket Gamma are all free/public

## Data Sources

| Source | What | Auth |
|--------|------|------|
| `xtracker.polymarket.com/api` | Elon tweet counts | None |
| `api.coingecko.com/api/v3` | BTC/ETH/SOL prices | None |
| `gamma-api.polymarket.com` | Active market odds | None |

## Running Locally

```bash
npm install
npm run dev
# Open http://localhost:3000
```

## API Routes

```
GET /api/tweets   — XTracker data (active tracking periods + stats)
GET /api/prices   — CoinGecko prices + alert levels
GET /api/markets  — Active Polymarket markets (Elon + crypto)
GET /api/edge     — Calculated edge signals
```

## Configuration

Alert levels are in `lib/coingecko.ts` under `ALERT_LEVELS`. Edit to add/remove thresholds.

## Limitations

- **Edge model is simple** — lognormal for crypto, normal for tweets. Real-world has fat tails.
- **CoinGecko rate limit** — 30 req/min on free tier. Dashboard refreshes every 60s.
- **No position tracking** — This is a signal dashboard, not a trading bot.
- ⚠️ Not financial advice. Always do your own research.

## Built By

Jarvis (overnight build) — Feb 19, 2026
