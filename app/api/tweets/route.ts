import { NextResponse } from "next/server";
import { getAllActiveDetails } from "@/lib/xtracker";

export const runtime = "edge";
export const revalidate = 30;

export async function GET() {
  try {
    const details = await getAllActiveDetails();

    return NextResponse.json({
      trackings: details.map((d) => d.tracking),
      trackingDetails: details,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch XTracker data", details: String(error) },
      { status: 500 }
    );
  }
}
