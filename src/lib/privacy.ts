import type {
  AgreementDTO,
  ApprovalDecision,
  DirectoryMemberDTO,
  GroupRole,
  PhotoDTO,
} from "@shared/types";
import { getDb } from "./db";
import { createSignedPhotoUrl } from "./signed-urls";

/**
 * Verifies membership in a group. Zero-trust gate for all group-scoped APIs.
 */
export function assertGroupMember(groupId: string, userId: string): { role: GroupRole } | null {
  const db = getDb();
  const row = db
    .prepare("SELECT role FROM group_members WHERE group_id = ? AND user_id = ?")
    .get(groupId, userId) as { role: GroupRole } | undefined;
  return row ?? null;
}

/**
 * Protected Directory (Allowlist + Opt-in + Zero Social Friction)
 * Only injects contact fields when:
 * - viewer === owner (self), OR
 * - owner has is_sharing_enabled = 1 AND explicit row exists in contact_visibility for (owner, viewer, group)
 * Never leaks whether a user disabled sharing or excluded the viewer.
 */
export function getProtectedDirectory(groupId: string, viewerUserId: string): DirectoryMemberDTO[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        u.id AS user_id,
        u.display_name,
        u.avatar_url,
        gm.role,
        cp.is_sharing_enabled,
        cp.full_name,
        cp.phone,
        cp.email,
        cp.address_text,
        cp.address_lat,
        cp.address_lng,
        cp.emergency_notes,
        cv.can_view_address,
        cv.can_view_phone,
        cv.can_view_email
      FROM group_members gm
      JOIN users u ON u.id = gm.user_id
      LEFT JOIN contact_profiles cp ON cp.user_id = u.id
      LEFT JOIN contact_visibility cv
        ON cv.owner_user_id = u.id
        AND cv.viewer_user_id = ?
        AND cv.group_id = gm.group_id
      WHERE gm.group_id = ?
      ORDER BY (u.id = ?) DESC, u.display_name ASC
      `
    )
    .all(viewerUserId, groupId, viewerUserId) as Array<{
    user_id: string;
    display_name: string;
    avatar_url: string | null;
    role: GroupRole;
    is_sharing_enabled: number | null;
    full_name: string | null;
    phone: string | null;
    email: string | null;
    address_text: string | null;
    address_lat: number | null;
    address_lng: number | null;
    emergency_notes: string | null;
    can_view_address: number | null;
    can_view_phone: number | null;
    can_view_email: number | null;
  }>;

  return rows.map((row) => {
    const isSelf = row.user_id === viewerUserId;
    const sharingOn = row.is_sharing_enabled === 1;

    if (isSelf) {
      const hasAnyData = Boolean(
        row.full_name || row.phone || row.email || row.address_text || row.emergency_notes
      );
      return {
        userId: row.user_id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        role: row.role,
        isSelf: true,
        isPrivate: !sharingOn || !hasAnyData,
        contact: {
          fullName: row.full_name,
          phone: row.phone,
          email: row.email,
          addressText: row.address_text,
          addressLat: row.address_lat,
          addressLng: row.address_lng,
          emergencyNotes: row.emergency_notes,
        },
      };
    }

    const canAddress = sharingOn && row.can_view_address === 1;
    const canPhone = sharingOn && row.can_view_phone === 1;
    const canEmail = sharingOn && row.can_view_email === 1;
    const hasAnyPermission = canAddress || canPhone || canEmail;

    if (!hasAnyPermission) {
      // Zero social friction: always neutral "private" without exposing why
      return {
        userId: row.user_id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        role: row.role,
        isSelf: false,
        isPrivate: true,
        contact: null,
      };
    }

    const phone = canPhone ? row.phone : null;
    const email = canEmail ? row.email : null;
    const addressText = canAddress ? row.address_text : null;
    const addressLat = canAddress ? row.address_lat : null;
    const addressLng = canAddress ? row.address_lng : null;

    const anyVisibleValue = Boolean(phone || email || addressText || row.full_name);

    return {
      userId: row.user_id,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      role: row.role,
      isSelf: false,
      isPrivate: !anyVisibleValue,
      contact: anyVisibleValue
        ? {
            fullName: row.full_name,
            phone,
            email,
            addressText,
            addressLat,
            addressLng,
            emergencyNotes: canAddress || canPhone ? row.emergency_notes : null,
          }
        : null,
    };
  });
}

/**
 * Protected Photos (Selective Denylist + Signed URLs)
 * Filters strictly with NOT EXISTS on photo_blocks.
 */
export function getProtectedPhotos(groupId: string, viewerUserId: string): PhotoDTO[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        p.id,
        p.group_id,
        p.uploader_id,
        u.display_name AS uploader_name,
        u.avatar_url AS uploader_avatar,
        p.caption,
        p.created_at
      FROM photos p
      JOIN users u ON u.id = p.uploader_id
      WHERE p.group_id = ?
        AND EXISTS (
          SELECT 1 FROM group_members gm
          WHERE gm.group_id = p.group_id AND gm.user_id = ?
        )
        AND NOT EXISTS (
          SELECT 1 FROM photo_blocks pb
          WHERE pb.photo_id = p.id AND pb.blocked_user_id = ?
        )
      ORDER BY p.created_at DESC
      `
    )
    .all(groupId, viewerUserId, viewerUserId) as Array<{
    id: string;
    group_id: string;
    uploader_id: string;
    uploader_name: string;
    uploader_avatar: string | null;
    caption: string | null;
    created_at: string;
  }>;

  const getBlocksStmt = db.prepare(
    "SELECT blocked_user_id FROM photo_blocks WHERE photo_id = ?"
  );

  return rows.map((row) => {
    const isOwner = row.uploader_id === viewerUserId;
    const base: PhotoDTO = {
      id: row.id,
      groupId: row.group_id,
      uploaderId: row.uploader_id,
      uploaderName: row.uploader_name,
      uploaderAvatar: row.uploader_avatar,
      caption: row.caption,
      createdAt: row.created_at,
      signedUrl: createSignedPhotoUrl({ photoId: row.id, viewerUserId }),
      isOwner,
    };

    if (isOwner) {
      const blocks = (getBlocksStmt.all(row.id) as Array<{ blocked_user_id: string }>).map(
        (b) => b.blocked_user_id
      );
      base.blockedUserIds = blocks;
      base.blockedCount = blocks.length;
    }

    return base;
  });
}

/**
 * Checks whether a specific user is allowed to access a photo's binary content.
 */
export function canUserAccessPhoto(photoId: string, userId: string): {
  allowed: boolean;
  storagePath?: string;
  mimeType?: string;
} {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT p.storage_path, p.mime_type
      FROM photos p
      JOIN group_members gm ON gm.group_id = p.group_id AND gm.user_id = ?
      WHERE p.id = ?
        AND NOT EXISTS (
          SELECT 1 FROM photo_blocks pb
          WHERE pb.photo_id = p.id AND pb.blocked_user_id = ?
        )
      `
    )
    .get(userId, photoId, userId) as { storage_path: string; mime_type: string } | undefined;

  if (!row) {
    return { allowed: false };
  }
  return {
    allowed: true,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
  };
}

/**
 * Protected Agreements:
 * - Returns all 'published' agreements of the group
 * - Returns 'pending_consent' (and user's own 'rejected') agreements ONLY if the viewer is in agreement_approvals
 */
export function getVisibleAgreements(groupId: string, viewerUserId: string): AgreementDTO[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        a.id,
        a.group_id,
        a.source_conversation_id,
        a.source_message_id,
        a.proposed_by,
        u.display_name AS proposed_by_name,
        a.title,
        a.summary,
        a.status,
        a.published_at,
        a.created_at
      FROM agreements a
      JOIN users u ON u.id = a.proposed_by
      WHERE a.group_id = ?
        AND (
          a.status = 'published'
          OR EXISTS (
            SELECT 1 FROM agreement_approvals aa
            WHERE aa.agreement_id = a.id AND aa.user_id = ?
          )
        )
      ORDER BY
        CASE a.status WHEN 'pending_consent' THEN 0 WHEN 'published' THEN 1 ELSE 2 END,
        COALESCE(a.published_at, a.created_at) DESC
      `
    )
    .all(groupId, viewerUserId) as Array<{
    id: string;
    group_id: string;
    source_conversation_id: string | null;
    source_message_id: string | null;
    proposed_by: string;
    proposed_by_name: string;
    title: string;
    summary: string;
    status: "pending_consent" | "published" | "rejected";
    published_at: string | null;
    created_at: string;
  }>;

  const approvalsStmt = db.prepare(
    `
    SELECT
      aa.user_id,
      u.display_name,
      u.avatar_url,
      aa.decision,
      aa.decided_at
    FROM agreement_approvals aa
    JOIN users u ON u.id = aa.user_id
    WHERE aa.agreement_id = ?
    ORDER BY u.display_name ASC
    `
  );

  return rows.map((row) => {
    const approvals = (
      approvalsStmt.all(row.id) as Array<{
        user_id: string;
        display_name: string;
        avatar_url: string | null;
        decision: ApprovalDecision;
        decided_at: string | null;
      }>
    ).map((a) => ({
      userId: a.user_id,
      displayName: a.display_name,
      avatarUrl: a.avatar_url,
      decision: a.decision,
      decidedAt: a.decided_at,
    }));

    const mine = approvals.find((a) => a.userId === viewerUserId)?.decision ?? null;

    return {
      id: row.id,
      groupId: row.group_id,
      sourceConversationId: row.source_conversation_id,
      sourceMessageId: row.source_message_id,
      proposedBy: row.proposed_by,
      proposedByName: row.proposed_by_name,
      title: row.title,
      summary: row.summary,
      status: row.status,
      publishedAt: row.published_at,
      createdAt: row.created_at,
      approvals,
      myDecision: mine,
    };
  });
}

/**
 * Atomic Consensus State Machine:
 * - Only listed participants can vote.
 * - Cannot mutate an already published or rejected agreement.
 * - If decision === 'rejected' -> agreement immediately transitions to 'rejected' (never published).
 * - If 100% of required participants have 'approved' -> agreement transitions to 'published' with published_at.
 */
export function castAgreementVote(params: {
  agreementId: string;
  userId: string;
  decision: "approved" | "rejected";
}): {
  ok: boolean;
  error?: string;
  statusCode?: number;
  agreementStatus?: "pending_consent" | "published" | "rejected";
  groupId?: string;
} {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const agreement = db
      .prepare("SELECT id, group_id, status FROM agreements WHERE id = ?")
      .get(params.agreementId) as
      | { id: string; group_id: string; status: "pending_consent" | "published" | "rejected" }
      | undefined;

    if (!agreement) {
      db.exec("ROLLBACK");
      return { ok: false, error: "Acuerdo no encontrado.", statusCode: 404 };
    }

    const approval = db
      .prepare("SELECT decision FROM agreement_approvals WHERE agreement_id = ? AND user_id = ?")
      .get(params.agreementId, params.userId) as { decision: ApprovalDecision } | undefined;

    if (!approval) {
      db.exec("ROLLBACK");
      return {
        ok: false,
        error: "No tienes permiso para votar en este acuerdo.",
        statusCode: 403,
      };
    }

    if (agreement.status !== "pending_consent") {
      db.exec("ROLLBACK");
      return {
        ok: true,
        agreementStatus: agreement.status,
        groupId: agreement.group_id,
      };
    }

    const now = new Date().toISOString();
    db.prepare(
      "UPDATE agreement_approvals SET decision = ?, decided_at = ? WHERE agreement_id = ? AND user_id = ?"
    ).run(params.decision, now, params.agreementId, params.userId);

    const allApprovals = db
      .prepare("SELECT decision FROM agreement_approvals WHERE agreement_id = ?")
      .all(params.agreementId) as Array<{ decision: ApprovalDecision }>;

    let nextStatus: "pending_consent" | "published" | "rejected" = "pending_consent";

    if (allApprovals.some((a) => a.decision === "rejected")) {
      nextStatus = "rejected";
      db.prepare("UPDATE agreements SET status = 'rejected' WHERE id = ?").run(params.agreementId);
    } else if (allApprovals.length > 0 && allApprovals.every((a) => a.decision === "approved")) {
      nextStatus = "published";
      db.prepare("UPDATE agreements SET status = 'published', published_at = ? WHERE id = ?").run(
        now,
        params.agreementId
      );
    }

    db.exec("COMMIT");
    return { ok: true, agreementStatus: nextStatus, groupId: agreement.group_id };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
