import { NextRequest, NextResponse } from "next/server";
import { updateProfileSchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emitGroupEvent } from "@/lib/realtime";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        user_id,
        is_sharing_enabled,
        full_name,
        phone,
        email,
        address_text,
        address_lat,
        address_lng,
        emergency_notes,
        updated_at
      FROM contact_profiles
      WHERE user_id = ?
      `
    )
    .get(user.id) as
    | {
        user_id: string;
        is_sharing_enabled: number;
        full_name: string | null;
        phone: string | null;
        email: string | null;
        address_text: string | null;
        address_lat: number | null;
        address_lng: number | null;
        emergency_notes: string | null;
        updated_at: string;
      }
    | undefined;

  return NextResponse.json({
    profile: row
      ? {
          userId: row.user_id,
          isSharingEnabled: row.is_sharing_enabled === 1,
          fullName: row.full_name ?? user.display_name,
          phone: row.phone ?? user.phone ?? "",
          email: row.email ?? user.email,
          addressText: row.address_text ?? "",
          addressLat: row.address_lat,
          addressLng: row.address_lng,
          emergencyNotes: row.emergency_notes ?? "",
          updatedAt: row.updated_at,
        }
      : {
          userId: user.id,
          isSharingEnabled: false,
          fullName: user.display_name,
          phone: user.phone ?? "",
          email: user.email,
          addressText: "",
          addressLat: null,
          addressLng: null,
          emergencyNotes: "",
          updatedAt: null,
        },
  });
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const body = await request.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO contact_profiles (
      user_id, is_sharing_enabled, full_name, phone, email,
      address_text, address_lat, address_lng, emergency_notes, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      is_sharing_enabled = excluded.is_sharing_enabled,
      full_name = excluded.full_name,
      phone = excluded.phone,
      email = excluded.email,
      address_text = excluded.address_text,
      address_lat = excluded.address_lat,
      address_lng = excluded.address_lng,
      emergency_notes = excluded.emergency_notes,
      updated_at = excluded.updated_at
    `
  ).run(
    user.id,
    d.isSharingEnabled ? 1 : 0,
    d.fullName || null,
    d.phone || null,
    d.email || null,
    d.addressText || null,
    d.addressLat ?? null,
    d.addressLng ?? null,
    d.emergencyNotes || null,
    now
  );

  // Notify all groups the user belongs to
  const groups = db
    .prepare("SELECT group_id FROM group_members WHERE user_id = ?")
    .all(user.id) as Array<{ group_id: string }>;
  for (const g of groups) {
    emitGroupEvent(g.group_id, "directory");
  }

  return NextResponse.json({ ok: true, updatedAt: now });
}
