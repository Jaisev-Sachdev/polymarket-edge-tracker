import { NextResponse } from "next/server";
import { getCryptoPrices, checkAlerts } from "@/lib/coingecko";

export const runtime = "edge";
export const revalidate = 60;

export async function GET() {
  try {
    const prices = await getCryptoPrices();
    const alerts = checkAlerts(prices);

    return NextResponse.json({
      prices,
      alerts,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch prices", details: String(error) },
      { status: 500 }
    );
  }
}
