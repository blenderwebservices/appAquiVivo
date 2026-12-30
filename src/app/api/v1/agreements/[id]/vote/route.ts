import { NextRequest, NextResponse } from "next/server";
import { voteAgreementSchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { castAgreementVote } from "@/lib/privacy";
import { emitGroupEvent } from "@/lib/realtime";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { id: agreementId } = await context.params;
  const body = await request.json();
  const parsed = voteAgreementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Voto inválido" }, { status: 400 });
  }

  const result = castAgreementVote({
    agreementId,
    userId: user.id,
    decision: parsed.data.decision,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.statusCode ?? 400 }
    );
  }

  if (result.groupId) {
    emitGroupEvent(result.groupId, "agreement");
  }

  return NextResponse.json({
    ok: true,
    status: result.agreementStatus,
  });
}
