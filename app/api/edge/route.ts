import { NextResponse } from "next/server";
import { getActiveTrackings, getTrackingStats } from "@/lib/xtracker";
import { getCryptoPrices } from "@/lib/coingecko";
import { getElonMarkets, getCryptoMarkets, calculateEdge, EdgeSignal } from "@/lib/polymarket";

export const runtime = "edge";
export const revalidate = 60;

// Parse bracket from market title like "40-64 tweets" → [40, 64]
function parseBracket(question: string): [number, number] | null {
  const match = question.match(/(\d+)[–\-–](\d+)\s*(tweets?|posts?)/i);
  if (match) return [parseInt(match[1]), parseInt(match[2])];
  const ltMatch = question.match(/(?:less than|under|below)\s*(\d+)/i);
  if (ltMatch) return [0, parseInt(ltMatch[1])];
  const gtMatch = question.match(/(?:more than|over|above|at least)\s*(\d+)/i);
  if (gtMatch) return [parseInt(gtMatch[1]), 999];
  return null;
}

// Given projected tweet count, calculate probability for each bracket
function tweetCountProbability(
  projectedCount: number,
  bracket: [number, number],
  uncertainty: number = 20 // stddev in tweet counts
): number {
  const [low, high] = bracket;
  // Simple normal distribution approximation
  const z_low = (low - projectedCount) / uncertainty;
  const z_high = (high + 1 - projectedCount) / uncertainty;

  // Approximation of normal CDF
  function phi(z: number): number {
    const a = 0.3480242;
    const b = -0.0958798;
    const c = 0.7478556;
    const p = 0.47047;
    const t = 1 / (1 + p * Math.abs(z));
    const poly = (a + (b + c * t) * t) * t;
    const result = 1 - poly * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
    return z >= 0 ? result : 1 - result;
  }

  return Math.max(0, Math.min(1, phi(z_high) - phi(z_low)));
}

// Price level to probability for crypto markets
function priceProximityProbability(
  currentPrice: number,
  targetPrice: number,
  direction: "above" | "below",
  timeHoursLeft: number
): number {
  // Rough volatility-based estimate (BTC ~3% daily vol)
  const dailyVol = 0.035;
  const periodVol = dailyVol * Math.sqrt(timeHoursLeft / 24);
  const logReturn = Math.log(targetPrice / currentPrice);
  const z = logReturn / periodVol;

  function phi(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989423 * Math.exp((-z * z) / 2);
    const poly =
      t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    const result = 1 - d * poly;
    return z >= 0 ? result : 1 - result;
  }

  return direction === "above" ? 1 - phi(z) : phi(z);
}

export async function GET() {
  try {
    const [trackings, prices, elonMarkets, cryptoMarkets] = await Promise.all([
      getActiveTrackings(),
      getCryptoPrices(),
      getElonMarkets(),
      getCryptoMarkets(),
    ]);

    const signals: EdgeSignal[] = [];

    // === ELON TWEET EDGES ===
    if (trackings.length > 0) {
      const statsPromises = trackings.slice(0, 3).map((t) =>
        getTrackingStats(t.id).catch(() => null)
      );
      const statsResults = await Promise.all(statsPromises);

      for (const statsResult of statsResults) {
        if (!statsResult) continue;
        const { tracking, stats } = statsResult;
        if (!tracking.projectedCount) continue;

        // Find matching Polymarket markets
        const periodLabel = tracking.title?.split(" ").slice(-2).join(" "); // e.g. "Feb 19"
        const matchingMarkets = elonMarkets.filter((m) => {
          const title = m.question.toLowerCase();
          return title.includes("elon") || title.includes("tweet") || title.includes("post");
        });

        for (const market of matchingMarkets.slice(0, 4)) {
          const bracket = parseBracket(market.question);
          if (!bracket) continue;

          const prob = tweetCountProbability(
            tracking.projectedCount,
            bracket,
            Math.max(10, stats.hoursRemaining * stats.runRate * 0.1 + 15)
          );

          const signal = calculateEdge(market, prob, "YES");
          if (signal && signal.confidence !== "low") {
            signals.push({
              ...signal,
              reason: `XTracker projects ${tracking.projectedCount} tweets. ${signal.reason}. Run rate: ${stats.runRate}/hr, ${stats.hoursRemaining}h left.`,
            });
          }
        }
      }
    }

    // === CRYPTO PRICE EDGES ===
    for (const price of prices) {
      const now = new Date();
      
      for (const market of cryptoMarkets) {
        const q = market.question.toLowerCase();
        const coinId = price.id;
        
        if (!q.includes(coinId) && !q.includes(price.symbol.toLowerCase())) continue;

        // Parse target price from question
        const priceMatch = market.question.match(/\$(\d+(?:,\d+)?(?:\.\d+)?)[kK]?/);
        if (!priceMatch) continue;

        let targetPrice = parseFloat(priceMatch[1].replace(",", ""));
        if (market.question.includes("k") || market.question.includes("K")) {
          targetPrice *= 1000;
        }

        const endDate = new Date(market.endDate);
        const hoursLeft = Math.max(1, (endDate.getTime() - now.getTime()) / 3600000);
        const direction = q.includes("reach") || q.includes("above") || q.includes("over") || q.includes("exceed") ? "above" : "below";

        const impliedProb = priceProximityProbability(
          price.current_price,
          targetPrice,
          direction,
          hoursLeft
        );

        const signal = calculateEdge(market, impliedProb, "YES");
        if (signal && Math.abs(signal.edge) > 0.06) {
          signals.push({
            ...signal,
            reason: `${price.symbol} at $${price.current_price.toLocaleString()}, target $${targetPrice.toLocaleString()} ${direction} in ${Math.round(hoursLeft)}h. ${signal.reason}`,
          });
        }
      }
    }

    // Sort by edge magnitude
    signals.sort((a, b) => Math.abs(b.edge) - Math.abs(a.edge));

    return NextResponse.json({
      signals: signals.slice(0, 10),
      tweetsData: { activeTrackings: trackings.length },
      pricesData: { coins: prices.length },
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to calculate edge", details: String(error) },
      { status: 500 }
    );
  }
}
