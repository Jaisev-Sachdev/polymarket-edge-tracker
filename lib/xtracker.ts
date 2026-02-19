// XTracker API — public, no auth needed
// Tracks Elon Musk post counts for Polymarket tweet markets

const XTRACKER_BASE = "https://xtracker.polymarket.com/api";
const ELON_USER_ID = "c4e2a911-36ec-4453-8a39-1edb5e6b2969";

export interface XTrackerTracking {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  postCount: number;
  projectedCount?: number;
  status: "active" | "completed" | "upcoming";
}

export interface XTrackerStats {
  tracking: XTrackerTracking;
  stats: {
    postCount: number;
    hoursElapsed: number;
    hoursRemaining: number;
    projectedFinal: number;
    dailyAverage: number;
    runRate: number; // posts/hour
  };
}

async function fetchJson(url: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": "PolyEdgeTracker/1.0" },
    next: { revalidate: 30 }, // Cache 30s
  });
  if (!res.ok) throw new Error(`XTracker ${res.status}: ${url}`);
  return res.json();
}

export async function getActiveTrackings(): Promise<XTrackerTracking[]> {
  try {
    const data = await fetchJson(
      `${XTRACKER_BASE}/users/elonmusk/trackings?activeOnly=true`
    );
    return (data?.trackings || data || []).map((t: Record<string, unknown>) => ({
      id: t.id as string,
      title: t.title as string,
      startTime: t.startTime as string,
      endTime: t.endTime as string,
      postCount: (t.postCount as number) || 0,
      status: "active" as const,
    }));
  } catch (e) {
    console.error("XTracker error:", e);
    return [];
  }
}

export async function getTrackingStats(trackingId: string): Promise<XTrackerStats | null> {
  try {
    const data = await fetchJson(
      `${XTRACKER_BASE}/trackings/${trackingId}?includeStats=true`
    );
    const t = data?.tracking || data;
    const now = new Date();
    const start = new Date(t.startTime);
    const end = new Date(t.endTime);
    const hoursElapsed = Math.max(0, (now.getTime() - start.getTime()) / 3600000);
    const hoursTotal = (end.getTime() - start.getTime()) / 3600000;
    const hoursRemaining = Math.max(0, hoursTotal - hoursElapsed);
    const postCount = t.postCount || data?.stats?.postCount || 0;
    const runRate = hoursElapsed > 0 ? postCount / hoursElapsed : 0;
    const projectedFinal = postCount + runRate * hoursRemaining;

    return {
      tracking: {
        id: t.id,
        title: t.title,
        startTime: t.startTime,
        endTime: t.endTime,
        postCount,
        projectedCount: Math.round(projectedFinal),
        status: now < end ? "active" : "completed",
      },
      stats: {
        postCount,
        hoursElapsed: Math.round(hoursElapsed * 10) / 10,
        hoursRemaining: Math.round(hoursRemaining * 10) / 10,
        projectedFinal: Math.round(projectedFinal),
        dailyAverage: runRate * 24,
        runRate: Math.round(runRate * 10) / 10,
      },
    };
  } catch (e) {
    console.error("XTracker stats error:", e);
    return null;
  }
}

export async function getDailyMetrics(startDate: string, endDate: string) {
  try {
    const url = `${XTRACKER_BASE}/metrics/${ELON_USER_ID}?startDate=${startDate}&endDate=${endDate}`;
    const data = await fetchJson(url);
    return data?.metrics || data || [];
  } catch (e) {
    console.error("XTracker metrics error:", e);
    return [];
  }
}
