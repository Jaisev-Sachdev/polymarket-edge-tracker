import { NextResponse } from "next/server";
import { getAllActiveDetails } from "@/lib/xtracker";
import { getCryptoPrices } from "@/lib/coingecko";
import { getElonMarkets, getCryptoMarkets, calculateEdge, EdgeSignal } from "@/lib/polymarket";

export const runtime = "edge";
export const revalidate = 60;

// Parse bucket boundaries from market question
function parseBracket(question: string): [number, number] | null {
  const rangeMatch = question.match(/(\d+)[–\-–](\d+)\s*(tweets?|posts?)/i);
  if (rangeMatch) return [parseInt(rangeMatch[1]), parseInt(rangeMatch[2])];
  const ltMatch = question.match(/(?:less than|fewer than|under|below)\s*(\d+)/i);
  if (ltMatch) return [0, parseInt(ltMatch[1]) - 1];
  const gtMatch = question.match(/(?:more than|over|above|at least)\s*(\d+)/i);
  if (gtMatch) return [parseInt(gtMatch[1]), 9999];
  const exactMatch = question.match(/exactly\s*(\d+)/i);
  if (exactMatch) return [parseInt(exactMatch[1]), parseInt(exactMatch[1])];
  return null;
}

// Normal CDF approximation
function normCDF(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const poly = t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  const result = 1 - d * poly;
  return z >= 0 ? result : 1 - result;
}

// P(low <= X <= high) where X ~ Normal(mean, stddev)
function normalProbRange(mean: number, stddev: number, low: number, high: number): number {
  if (stddev <= 0) return mean >= low && mean <= high ? 1 : 0;
  return Math.max(0, Math.min(1, normCDF((high + 0.5 - mean) / stddev) - normCDF((low - 0.5 - mean) / stddev)));
}

// P(price reaches target in timeframe) using log-normal model
function logNormalProb(
  currentPrice: number,
  targetPrice: number,
  direction: "above" | "below",
  hoursLeft: number
): number {
  const dailyVol = 0.035; // 3.5% daily vol (BTC/ETH/SOL average)
  const periodVol = dailyVol * Math.sqrt(hoursLeft / 24);
  const logReturn = Math.log(targetPrice / currentPrice);
  const z = logReturn / periodVol;
  return direction === "above" ? 1 - normCDF(z) : normCDF(z);
}

export async function GET() {
  try {
    const [tweetDetails, prices, elonMarkets, cryptoMarkets] = await Promise.all([
      getAllActiveDetails(),
      getCryptoPrices(),
      getElonMarkets(),
      getCryptoMarkets(),
    ]);

    const signals: EdgeSignal[] = [];

    // === ELON TWEET EDGES ===
    for (const detail of tweetDetails) {
      const { stats, projectedCount, hoursRemaining } = detail;

      // Skip tracking periods that haven't started yet (no data)
      if (stats.total === 0 && stats.daysElapsed === 0) continue;

      // Uncertainty: higher when fewer hours elapsed, caps at ~30 tweets
      const daysElapsed = stats.daysElapsed || 1;
      const uncertainty = Math.max(15, 40 / Math.sqrt(daysElapsed));

      for (const market of elonMarkets.slice(0, 6)) {
        const bracket = parseBracket(market.question);
        if (!bracket) continue;

        const impliedProb = normalProbRange(projectedCount, uncertainty, bracket[0], bracket[1]);
        const signal = calculateEdge(market, impliedProb, "Yes");

        if (signal && Math.abs(signal.edge) > 0.05) {
          const bracketStr = bracket[1] >= 9999 ? `${bracket[0]}+` : `${bracket[0]}-${bracket[1]}`;
          signals.push({
            ...signal,
            reason: `XTracker: ${stats.total} tweets so far, projected ${projectedCount} total. ${hoursRemaining}h left. Bracket [${bracketStr}] implied at ${(impliedProb * 100).toFixed(1)}%, market prices at ${(signal.marketOdds * 100).toFixed(1)}%.`,
          });
        }
      }
    }

    // === CRYPTO PRICE EDGES ===
    const now = new Date();
    for (const price of prices) {
      for (const market of cryptoMarkets) {
        const q = market.question.toLowerCase();

        // Match coin
        const isBTC = (q.includes("bitcoin") || q.includes("btc")) && price.id === "bitcoin";
        const isETH = (q.includes("ethereum") || q.includes("eth")) && price.id === "ethereum";
        const isSOL = (q.includes("solana") || q.includes("sol")) && price.id === "solana";
        if (!isBTC && !isETH && !isSOL) continue;

        const endDate = new Date(market.endDate);
        const hoursLeft = Math.max(1, (endDate.getTime() - now.getTime()) / 3600000);

        // Parse price range (between $X and $Y)
        const betweenMatch = market.question.match(/between\s*\$\s*([\d,]+)\s*and\s*\$\s*([\d,]+)/i);
        if (betweenMatch) {
          const lo = parseFloat(betweenMatch[1].replace(/,/g, ""));
          const hi = parseFloat(betweenMatch[2].replace(/,/g, ""));
          // P(lo <= price <= hi) = P(price >= lo) - P(price >= hi)
          const probAboveLo = logNormalProb(price.current_price, lo, "above", hoursLeft);
          const probAboveHi = logNormalProb(price.current_price, hi, "above", hoursLeft);
          const impliedProb = Math.max(0, probAboveLo - probAboveHi);
          const signal = calculateEdge(market, impliedProb, "Yes");
          if (signal && Math.abs(signal.edge) > 0.06) {
            signals.push({
              ...signal,
              reason: `${price.symbol} at $${price.current_price.toLocaleString("en-US", { maximumFractionDigits: 0 })}. P(between $${lo.toLocaleString()}-$${hi.toLocaleString()}) ≈ ${(impliedProb * 100).toFixed(1)}%, market: ${(signal.marketOdds * 100).toFixed(1)}%. ${Math.round(hoursLeft)}h left.`,
            });
          }
          continue;
        }

        // Parse single price target (above/below)
        const priceMatch = market.question.match(/\$\s*([\d,]+(?:\.\d+)?)/);
        if (!priceMatch) continue;
        const targetPrice = parseFloat(priceMatch[1].replace(/,/g, ""));

        const direction =
          q.includes("above") || q.includes("over") || q.includes("exceed") ||
          q.includes("reach") || q.includes("break") || q.includes("greater than") ||
          q.includes("higher than") || q.includes("more than")
            ? "above"
            : "below";

        const impliedProb = logNormalProb(price.current_price, targetPrice, direction, hoursLeft);
        const signal = calculateEdge(market, impliedProb, "Yes");

        if (signal && Math.abs(signal.edge) > 0.06 && signal.confidence !== "low") {
          signals.push({
            ...signal,
            reason: `${price.symbol} at $${price.current_price.toLocaleString("en-US", { maximumFractionDigits: 0 })}, needs to go ${direction} $${targetPrice.toLocaleString()}. Implied: ${(impliedProb * 100).toFixed(1)}%, market: ${(signal.marketOdds * 100).toFixed(1)}%. ${Math.round(hoursLeft)}h left.`,
          });
        }
      }
    }

    // Sort by edge magnitude (highest first)
    signals.sort((a, b) => Math.abs(b.edge) - Math.abs(a.edge));

    return NextResponse.json({
      signals: signals.slice(0, 10),
      meta: {
        tweetTrackings: tweetDetails.length,
        coinCount: prices.length,
        elonMarkets: elonMarkets.length,
        cryptoMarkets: cryptoMarkets.length,
      },
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to calculate edge", details: String(error) },
      { status: 500 }
    );
  }
}
