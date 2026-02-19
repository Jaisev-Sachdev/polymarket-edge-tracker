// XTracker API — public, no auth needed
// https://xtracker.polymarket.com
// Tracks Elon Musk post counts for Polymarket tweet markets

const XTRACKER_BASE = "https://xtracker.polymarket.com/api";

export interface XTrackerTracking {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface XTrackerStats {
  total: number;       // current cumulative count
  pace: number;        // projected final count
  percentComplete: number;
  daysElapsed: number;
  daysRemaining: number;
  daysTotal: number;
  isComplete: boolean;
  daily: { date: string; count: number; cumulative: number }[];
}

export interface TrackingDetail {
  tracking: XTrackerTracking;
  stats: XTrackerStats;
  // Computed
  runRate: number;  // posts per hour (based on last 24h)
  projectedCount: number;
  hoursRemaining: number;
}

async function fetchJson(url: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": "PolyEdgeTracker/1.0" },
    next: { revalidate: 30 },
  });
  if (!res.ok) throw new Error(`XTracker ${res.status}: ${url}`);
  const body = await res.json();
  return body?.success ? body.data : body;
}

export async function getActiveTrackings(): Promise<XTrackerTracking[]> {
  try {
    const data = await fetchJson(`${XTRACKER_BASE}/users/elonmusk/trackings?activeOnly=true`);
    const arr = Array.isArray(data) ? data : [];
    return arr.filter((t: XTrackerTracking) => t.isActive);
  } catch (e) {
    console.error("XTracker trackings error:", e);
    return [];
  }
}

export async function getTrackingDetail(trackingId: string): Promise<TrackingDetail | null> {
  try {
    const data = await fetchJson(`${XTRACKER_BASE}/trackings/${trackingId}?includeStats=true`);

    const tracking: XTrackerTracking = {
      id: data.id,
      title: data.title,
      startDate: data.startDate,
      endDate: data.endDate,
      isActive: data.isActive,
    };

    const stats: XTrackerStats = data.stats || {
      total: 0,
      pace: 0,
      percentComplete: 0,
      daysElapsed: 0,
      daysRemaining: 0,
      daysTotal: 0,
      isComplete: false,
      daily: [],
    };

    // Calculate run rate from last 24h of hourly data
    const daily = stats.daily || [];
    const last24 = daily.slice(-24);
    const last24Total = last24.reduce((sum, d) => sum + d.count, 0);
    const runRate = last24Total / Math.max(1, last24.length);

    // Hours remaining
    const now = new Date();
    const end = new Date(tracking.endDate);
    const hoursRemaining = Math.max(0, (end.getTime() - now.getTime()) / 3600000);

    return {
      tracking,
      stats,
      runRate: Math.round(runRate * 10) / 10,
      projectedCount: stats.pace || Math.round(stats.total + runRate * hoursRemaining),
      hoursRemaining: Math.round(hoursRemaining * 10) / 10,
    };
  } catch (e) {
    console.error("XTracker detail error:", e);
    return null;
  }
}

export async function getAllActiveDetails(): Promise<TrackingDetail[]> {
  try {
    const trackings = await getActiveTrackings();
    const details = await Promise.all(
      trackings.slice(0, 4).map((t) => getTrackingDetail(t.id).catch(() => null))
    );
    return details.filter((d): d is TrackingDetail => d !== null);
  } catch (e) {
    console.error("XTracker getAllActive error:", e);
    return [];
  }
}
