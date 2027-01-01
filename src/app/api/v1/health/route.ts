import { NextResponse } from "next/server";
import { describeServerError, getDataDirStrategy, getDb } from "@/lib/db";
import { getMailerConfigStatus } from "@/lib/mailer";

export async function GET() {
  const mailer = getMailerConfigStatus();
  try {
    const db = getDb();
    const demoRow = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE auth_provider_id LIKE 'demo:%'")
      .get() as { count: number };

    return NextResponse.json({
      ok: true,
      nodeVersion: process.version,
      db: {
        status: "ok",
        storageStrategy: getDataDirStrategy(),
        demoUsersCount: demoRow.count,
      },
      mailer,
    });
  } catch (err) {
    console.error("[health] Database check failed:", err);
    return NextResponse.json(
      {
        ok: false,
        nodeVersion: process.version,
        db: {
          status: "error",
          error: describeServerError(err),
        },
        mailer,
      },
      { status: 500 }
    );
  }
}
