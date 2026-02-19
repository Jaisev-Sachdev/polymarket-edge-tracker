"use client";

import { useState, useEffect, useCallback } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface TweetTracking {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

interface XTrackerStats {
  total: number;
  pace: number;
  percentComplete: number;
  daysElapsed: number;
  daysRemaining: number;
  daysTotal: number;
  isComplete: boolean;
}

interface TrackingDetail {
  tracking: TweetTracking;
  stats: XTrackerStats;
  runRate: number;
  projectedCount: number;
  hoursRemaining: number;
}

interface CryptoPrice {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  price_change_percentage_24h: number;
  high_24h: number;
  low_24h: number;
  volume_24h: number;
}

interface MarketOutcome {
  name: string;
  price: number;
  volume: number;
}

interface PolyMarket {
  id: string;
  slug: string;
  question: string;
  category: "elon" | "crypto" | "other";
  endDate: string;
  volume: number;
  outcomes: MarketOutcome[];
}

interface EdgeSignal {
  market: PolyMarket;
  outcome: string;
  marketOdds: number;
  impliedOdds: number;
  edge: number;
  confidence: "high" | "medium" | "low";
  signal: "buy" | "sell" | "hold";
  reason: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number, decimals = 2) {
  return n.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

function fmtPct(n: number) {
  const sign = n >= 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

function timeAgo(iso: string) {
  const d = new Date(iso);
  const secs = Math.floor((Date.now() - d.getTime()) / 1000);
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  return `${Math.floor(secs / 3600)}h ago`;
}

function hoursUntil(iso: string) {
  const h = (new Date(iso).getTime() - Date.now()) / 3600000;
  if (h < 0) return "Ended";
  if (h < 1) return `${Math.round(h * 60)}m left`;
  if (h < 24) return `${h.toFixed(1)}h left`;
  return `${Math.floor(h / 24)}d ${Math.floor(h % 24)}h left`;
}

// ── Components ────────────────────────────────────────────────────────────────

function PulsingDot({ color = "green" }: { color?: string }) {
  return (
    <span className="relative flex h-2 w-2">
      <span
        className={`animate-ping absolute inline-flex h-full w-full rounded-full bg-${color}-400 opacity-75`}
      />
      <span className={`relative inline-flex rounded-full h-2 w-2 bg-${color}-500`} />
    </span>
  );
}

function SectionHeader({
  icon,
  title,
  subtitle,
  live = false,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  live?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <span className="text-2xl">{icon}</span>
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-white font-bold text-lg">{title}</h2>
          {live && (
            <div className="flex items-center gap-1.5">
              <PulsingDot />
              <span className="text-green-400 text-xs">LIVE</span>
            </div>
          )}
        </div>
        {subtitle && <p className="text-gray-500 text-xs">{subtitle}</p>}
      </div>
    </div>
  );
}

function TweetTrackerCard({
  data,
}: {
  data: { trackingDetails: TrackingDetail[]; fetchedAt: string } | null;
}) {
  if (!data) {
    return (
      <div className="card animate-pulse">
        <div className="h-4 bg-gray-800 rounded w-1/2 mb-4" />
        <div className="h-20 bg-gray-800 rounded" />
      </div>
    );
  }

  const { trackingDetails } = data;

  if (trackingDetails.length === 0) {
    return (
      <div className="card">
        <SectionHeader icon="🐦" title="Elon Tweet Counter" subtitle="XTracker — real-time" live />
        <p className="text-gray-500 text-sm">No active tracking periods found.</p>
        <p className="text-gray-600 text-xs mt-1">Updated {timeAgo(data.fetchedAt)}</p>
      </div>
    );
  }

  return (
    <div className="card">
      <SectionHeader
        icon="🐦"
        title="Elon Tweet Counter"
        subtitle="XTracker — live post counting"
        live
      />
      <div className="space-y-4">
        {trackingDetails.map(({ tracking, stats, runRate, projectedCount, hoursRemaining }) => {
          const pct = stats.percentComplete / 100;
          return (
            <div key={tracking.id} className="border border-gray-800 rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1 mr-3">
                  <p className="text-white text-sm font-medium leading-tight">{tracking.title}</p>
                  <p className="text-gray-500 text-xs mt-0.5">
                    {hoursRemaining.toFixed(1)}h left · {Math.round(pct * 100)}% through period
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="text-green-400 text-3xl font-bold">{stats.total}</span>
                  <p className="text-gray-500 text-xs">tweets</p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-gray-800 rounded-full h-1.5 mb-3">
                <div
                  className="bg-green-500 h-1.5 rounded-full transition-all"
                  style={{ width: `${Math.min(100, pct * 100).toFixed(1)}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="stat-label">Run Rate</p>
                  <p className="text-yellow-400 font-bold">{runRate}/hr</p>
                </div>
                <div>
                  <p className="stat-label">Projected</p>
                  <p className="text-blue-400 font-bold">{projectedCount}</p>
                </div>
                <div>
                  <p className="stat-label">XTracker Pace</p>
                  <p className="text-purple-400 font-bold">{stats.pace}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-gray-700 text-xs mt-3">Updated {timeAgo(data.fetchedAt)}</p>
    </div>
  );
}

function CryptoPriceCard({
  data,
}: {
  data: { prices: CryptoPrice[]; alerts: { coin: string; level: { label: string } }[] } | null;
}) {
  if (!data) {
    return (
      <div className="card animate-pulse">
        <div className="h-4 bg-gray-800 rounded w-1/2 mb-4" />
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-gray-800 rounded" />
          ))}
        </div>
      </div>
    );
  }

  const priceIcons: Record<string, string> = { BTC: "₿", ETH: "Ξ", SOL: "◎" };
  const priceColors: Record<string, string> = {
    BTC: "text-orange-400",
    ETH: "text-blue-400",
    SOL: "text-purple-400",
  };

  return (
    <div className="card">
      <SectionHeader
        icon="📊"
        title="Crypto Prices"
        subtitle="CoinGecko — auto-refresh 60s"
        live
      />

      {data.alerts.length > 0 && (
        <div className="mb-3 p-2 bg-yellow-900/20 border border-yellow-800/50 rounded-lg">
          <p className="text-yellow-400 text-xs font-bold mb-1">⚡ PRICE ALERTS</p>
          {data.alerts.map((a, i) => (
            <p key={i} className="text-yellow-300 text-xs">
              {a.coin}: {a.level.label}
            </p>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {data.prices.map((p) => {
          const pos = p.price_change_percentage_24h >= 0;
          const pctStr = fmtPct(p.price_change_percentage_24h);
          return (
            <div
              key={p.id}
              className="flex items-center justify-between p-2 bg-gray-800/50 rounded-lg"
            >
              <div className="flex items-center gap-3">
                <span className={`text-xl ${priceColors[p.symbol] || "text-gray-400"}`}>
                  {priceIcons[p.symbol] || p.symbol}
                </span>
                <div>
                  <p className="text-white font-bold text-sm">{p.symbol}</p>
                  <p className="text-gray-500 text-xs">{p.name}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-white font-bold">
                  ${p.current_price >= 1000
                    ? fmt(p.current_price, 0)
                    : fmt(p.current_price, 2)}
                </p>
                <p className={pos ? "positive text-xs" : "negative text-xs"}>
                  {pctStr}
                </p>
              </div>
              <div className="text-right ml-4 hidden sm:block">
                <p className="text-gray-500 text-xs">
                  H: ${p.high_24h >= 1000 ? fmt(p.high_24h, 0) : fmt(p.high_24h, 2)}
                </p>
                <p className="text-gray-500 text-xs">
                  L: ${p.low_24h >= 1000 ? fmt(p.low_24h, 0) : fmt(p.low_24h, 2)}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MarketCard({ market }: { market: PolyMarket }) {
  const yes = market.outcomes.find((o) => o.name === "YES");
  const no = market.outcomes.find((o) => o.name === "NO");
  const yesPrice = yes?.price || 0.5;
  const noPrice = no?.price || 1 - yesPrice;

  return (
    <div className="border border-gray-800 rounded-lg p-3 hover:border-gray-700 transition-colors">
      <p className="text-gray-300 text-sm mb-2 leading-tight">{market.question}</p>
      <div className="flex gap-2 mb-2">
        <div className="flex-1 bg-green-900/30 border border-green-800/50 rounded p-1.5 text-center">
          <p className="text-green-400 font-bold">{(yesPrice * 100).toFixed(1)}¢</p>
          <p className="text-gray-500 text-xs">YES</p>
        </div>
        <div className="flex-1 bg-red-900/30 border border-red-800/50 rounded p-1.5 text-center">
          <p className="text-red-400 font-bold">{(noPrice * 100).toFixed(1)}¢</p>
          <p className="text-gray-500 text-xs">NO</p>
        </div>
      </div>
      <div className="flex justify-between text-xs text-gray-600">
        <span>Vol: ${fmt(market.volume, 0)}</span>
        <span>{hoursUntil(market.endDate)}</span>
      </div>
    </div>
  );
}

function MarketsPanel({
  data,
}: {
  data: {
    elonMarkets: PolyMarket[];
    cryptoMarkets: PolyMarket[];
    fetchedAt: string;
  } | null;
}) {
  const [tab, setTab] = useState<"elon" | "crypto">("elon");

  if (!data) {
    return (
      <div className="card animate-pulse">
        <div className="h-4 bg-gray-800 rounded w-1/2 mb-4" />
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <div key={i} className="h-20 bg-gray-800 rounded" />)}
        </div>
      </div>
    );
  }

  const markets = tab === "elon" ? data.elonMarkets : data.cryptoMarkets;

  return (
    <div className="card">
      <SectionHeader
        icon="🎯"
        title="Active Markets"
        subtitle="Live Polymarket odds"
        live
      />
      <div className="flex gap-2 mb-4">
        {(["elon", "crypto"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
              tab === t
                ? "bg-blue-600 text-white"
                : "bg-gray-800 text-gray-400 hover:bg-gray-700"
            }`}
          >
            {t === "elon" ? "🐦 Elon Tweets" : "💰 Crypto Price"}
          </button>
        ))}
      </div>
      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {markets.length === 0 ? (
          <p className="text-gray-500 text-sm">No active markets found.</p>
        ) : (
          markets.map((m) => <MarketCard key={m.id} market={m} />)
        )}
      </div>
      <p className="text-gray-700 text-xs mt-3">Updated {timeAgo(data.fetchedAt)}</p>
    </div>
  );
}

function EdgeSignalCard({ signal }: { signal: EdgeSignal }) {
  const edgePct = (signal.edge * 100).toFixed(1);
  const edgePos = signal.edge > 0;

  const signalStyle =
    signal.signal === "buy"
      ? "badge-buy"
      : signal.signal === "sell"
      ? "badge-sell"
      : "badge-hold";

  const confColor =
    signal.confidence === "high"
      ? "text-green-400"
      : signal.confidence === "medium"
      ? "text-yellow-400"
      : "text-gray-400";

  return (
    <div
      className={`border rounded-lg p-3 transition-all ${
        signal.confidence === "high"
          ? "border-green-800 bg-green-900/10"
          : signal.confidence === "medium"
          ? "border-yellow-800/50 bg-yellow-900/10"
          : "border-gray-800"
      }`}
    >
      <div className="flex items-start justify-between mb-2">
        <p className="text-gray-300 text-sm leading-tight flex-1 mr-2">
          {signal.market.question}
        </p>
        <div className="flex gap-1 flex-shrink-0">
          <span className={signalStyle}>{signal.signal.toUpperCase()}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-2 text-center">
        <div>
          <p className="stat-label">Market</p>
          <p className="text-white font-bold">{(signal.marketOdds * 100).toFixed(1)}¢</p>
        </div>
        <div>
          <p className="stat-label">Implied</p>
          <p className="text-blue-400 font-bold">{(signal.impliedOdds * 100).toFixed(1)}¢</p>
        </div>
        <div>
          <p className="stat-label">Edge</p>
          <p className={`font-bold ${edgePos ? "text-green-400" : "text-red-400"}`}>
            {edgePos ? "+" : ""}
            {edgePct}¢
          </p>
        </div>
      </div>

      <p className={`text-xs ${confColor} mb-1`}>
        {signal.confidence.toUpperCase()} confidence
      </p>
      <p className="text-gray-600 text-xs leading-tight">{signal.reason}</p>
    </div>
  );
}

function EdgePanel({
  data,
}: {
  data: { signals: EdgeSignal[]; fetchedAt: string } | null;
}) {
  if (!data) {
    return (
      <div className="card animate-pulse">
        <div className="h-4 bg-gray-800 rounded w-1/2 mb-4" />
        <div className="space-y-2">
          {[1, 2].map((i) => <div key={i} className="h-24 bg-gray-800 rounded" />)}
        </div>
      </div>
    );
  }

  const highSignals = data.signals.filter((s) => s.confidence === "high");
  const medSignals = data.signals.filter((s) => s.confidence === "medium");

  return (
    <div className="card">
      <SectionHeader
        icon="⚡"
        title="Edge Signals"
        subtitle="Statistical edges vs market odds"
        live
      />

      {data.signals.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-gray-500 text-2xl mb-2">🔍</p>
          <p className="text-gray-500 text-sm">No significant edges detected.</p>
          <p className="text-gray-600 text-xs mt-1">
            Markets may be efficiently priced right now.
          </p>
        </div>
      ) : (
        <>
          {highSignals.length > 0 && (
            <div className="mb-3">
              <p className="text-green-400 text-xs font-bold mb-2 uppercase tracking-wider">
                🔥 High Confidence
              </p>
              <div className="space-y-2">
                {highSignals.map((s, i) => (
                  <EdgeSignalCard key={i} signal={s} />
                ))}
              </div>
            </div>
          )}
          {medSignals.length > 0 && (
            <div>
              <p className="text-yellow-400 text-xs font-bold mb-2 uppercase tracking-wider">
                ⚠️ Medium Confidence
              </p>
              <div className="space-y-2">
                {medSignals.map((s, i) => (
                  <EdgeSignalCard key={i} signal={s} />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <p className="text-gray-700 text-xs mt-3">Recalculated {timeAgo(data.fetchedAt)}</p>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [tweetsData, setTweetsData] = useState<{
    trackingDetails: TrackingDetail[];
    fetchedAt: string;
  } | null>(null);
  const [pricesData, setPricesData] = useState<{
    prices: CryptoPrice[];
    alerts: { coin: string; level: { label: string } }[];
    fetchedAt: string;
  } | null>(null);
  const [marketsData, setMarketsData] = useState<{
    elonMarkets: PolyMarket[];
    cryptoMarkets: PolyMarket[];
    fetchedAt: string;
  } | null>(null);
  const [edgeData, setEdgeData] = useState<{
    signals: EdgeSignal[];
    fetchedAt: string;
  } | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [tweets, prices, markets, edge] = await Promise.allSettled([
        fetch("/api/tweets").then((r) => r.json()),
        fetch("/api/prices").then((r) => r.json()),
        fetch("/api/markets").then((r) => r.json()),
        fetch("/api/edge").then((r) => r.json()),
      ]);

      if (tweets.status === "fulfilled") setTweetsData(tweets.value);
      if (prices.status === "fulfilled") setPricesData(prices.value);
      if (markets.status === "fulfilled") setMarketsData(markets.value);
      if (edge.status === "fulfilled") setEdgeData(edge.value);
      setLastRefresh(new Date());
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 60000); // Refresh every 60s
    return () => clearInterval(interval);
  }, [fetchAll]);

  const edgeCount = edgeData?.signals?.filter(
    (s) => s.confidence === "high" && s.signal !== "hold"
  ).length || 0;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-950/95 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">⚡</span>
            <div>
              <h1 className="text-white font-bold text-lg leading-none">
                Polymarket Edge Tracker
              </h1>
              <p className="text-gray-500 text-xs">
                Elon tweet counter · BTC/ETH/SOL · Live odds
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {edgeCount > 0 && (
              <div className="flex items-center gap-1.5 bg-green-900/30 border border-green-800 px-3 py-1 rounded-full">
                <PulsingDot />
                <span className="text-green-400 text-sm font-bold">
                  {edgeCount} edge{edgeCount !== 1 ? "s" : ""} detected
                </span>
              </div>
            )}

            <button
              onClick={fetchAll}
              disabled={refreshing}
              className="flex items-center gap-2 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg text-sm text-gray-300 transition-all disabled:opacity-50"
            >
              <span className={refreshing ? "animate-spin" : ""}>🔄</span>
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            {lastRefresh && (
              <span className="text-gray-600 text-xs hidden sm:block">
                {lastRefresh.toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Top row: Tweet counter + Crypto prices */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <TweetTrackerCard data={tweetsData} />
          <CryptoPriceCard data={pricesData} />
        </div>

        {/* Bottom row: Markets + Edge signals */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <MarketsPanel data={marketsData} />
          <EdgePanel data={edgeData} />
        </div>

        {/* Footer */}
        <footer className="mt-8 text-center text-gray-700 text-xs">
          <p>
            Data: XTracker (Elon posts) · CoinGecko (prices) · Polymarket Gamma API (odds)
          </p>
          <p className="mt-1">
            Built by Jarvis · Auto-refreshes every 60s · Edge = statistical probability vs market odds
          </p>
          <p className="mt-1 text-gray-800">
            ⚠️ Not financial advice. Use for research only.
          </p>
        </footer>
      </main>
    </div>
  );
}
