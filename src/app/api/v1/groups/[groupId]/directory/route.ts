import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { assertGroupMember, getProtectedDirectory } from "@/lib/privacy";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { groupId } = await context.params;
  if (!assertGroupMember(groupId, user.id)) {
    return NextResponse.json({ error: "Sin acceso a este grupo" }, { status: 403 });
  }

  const members = getProtectedDirectory(groupId, user.id);
  return NextResponse.json({ members });
}
