import { NextResponse } from "next/server";
import { getActiveTrackings, getTrackingStats, getDailyMetrics } from "@/lib/xtracker";

export const runtime = "edge";
export const revalidate = 30;

export async function GET() {
  try {
    const trackings = await getActiveTrackings();

    // Get stats for each active tracking (limit to top 5)
    const statsPromises = trackings.slice(0, 5).map((t) =>
      getTrackingStats(t.id).catch(() => null)
    );
    const stats = await Promise.all(statsPromises);

    // Get 7-day daily metrics for context
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600000);
    const dailyMetrics = await getDailyMetrics(
      sevenDaysAgo.toISOString().split("T")[0],
      now.toISOString().split("T")[0]
    );

    return NextResponse.json({
      trackings,
      trackingStats: stats.filter(Boolean),
      dailyMetrics,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch XTracker data", details: String(error) },
      { status: 500 }
    );
  }
}
