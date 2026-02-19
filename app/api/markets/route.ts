import { NextResponse } from "next/server";
import { getElonMarkets, getCryptoMarkets } from "@/lib/polymarket";

export const runtime = "edge";
export const revalidate = 60;

export async function GET() {
  try {
    const [elonMarkets, cryptoMarkets] = await Promise.all([
      getElonMarkets(),
      getCryptoMarkets(),
    ]);

    return NextResponse.json({
      elonMarkets,
      cryptoMarkets,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch markets", details: String(error) },
      { status: 500 }
    );
  }
}
