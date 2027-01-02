import { describe, it, expect, beforeEach, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import path from "node:path";
import { resetDbForTests } from "@/lib/db";
import { seedDatabaseIfEmpty } from "@/lib/seed";
import {
  canUserAccessPhoto,
  castAgreementVote,
  getProtectedDirectory,
  getProtectedPhotos,
  getVisibleAgreements,
} from "@/lib/privacy";
import { createSignedPhotoUrl, verifySignedPhotoParams } from "@/lib/signed-urls";
import { getPublicOrigin } from "@/lib/url";
import { listDemoUsers, signJwt, verifyJwt } from "@/lib/auth";
import { hashPassword, verifyPassword, generateOpaqueToken, hashToken } from "@/lib/passwords";
import { getDb } from "@/lib/db";
import { buildWhatsAppInviteUrl } from "@shared/whatsapp";
import { NextRequest } from "next/server";
import { POST as changePasswordPost } from "@/app/api/v1/auth/change-password/route";
import { getMailerConfigStatus, sendTransactionalEmail } from "@/lib/mailer";

describe("CercaDeTi Zero-Trust Privacy & Consensus Engine", () => {
  beforeEach(() => {
    const db = new DatabaseSync(":memory:");
    resetDbForTests(db);
    seedDatabaseIfEmpty(db, path.join(os.tmpdir(), "cercadeti-test-uploads"));
  });

  it("enforces granular directory allowlist with zero social friction", () => {
    // Elena IS authorized by Carlos (full contact)
    const elenaView = getProtectedDirectory("grp_familia", "usr_elena");
    const carlosForElena = elenaView.find((m) => m.userId === "usr_carlos");
    expect(carlosForElena?.isPrivate).toBe(false);
    expect(carlosForElena?.contact?.addressText).toContain("Álvaro Obregón");
    expect(carlosForElena?.contact?.phone).toBe("+52 55 2345 6789");

    // Sofía has partial visibility on Carlos (phone + email, NO address)
    const sofiaView = getProtectedDirectory("grp_familia", "usr_sofia");
    const carlosForSofia = sofiaView.find((m) => m.userId === "usr_carlos");
    expect(carlosForSofia?.isPrivate).toBe(false);
    expect(carlosForSofia?.contact?.phone).toBe("+52 55 2345 6789");
    expect(carlosForSofia?.contact?.addressText).toBeNull();

    // Mateo is NOT on Carlos's allowlist AND Mateo has sharing disabled
    const mateoView = getProtectedDirectory("grp_familia", "usr_mateo");
    const carlosForMateo = mateoView.find((m) => m.userId === "usr_carlos");
    expect(carlosForMateo?.isPrivate).toBe(true);
    expect(carlosForMateo?.contact).toBeNull();

    // Nobody sees Mateo's private data because is_sharing_enabled = 0
    const mateoForElena = elenaView.find((m) => m.userId === "usr_mateo");
    expect(mateoForElena?.isPrivate).toBe(true);
    expect(mateoForElena?.contact).toBeNull();
  });

  it("enforces selective photo denylist (photo_blocks) and signed URL verification", () => {
    // Elena (uploader) sees pho_2 and its blockedCount = 1
    const elenaPhotos = getProtectedPhotos("grp_familia", "usr_elena");
    const surprisePhoto = elenaPhotos.find((p) => p.id === "pho_2");
    expect(surprisePhoto).toBeDefined();
    expect(surprisePhoto?.blockedCount).toBe(1);
    expect(surprisePhoto?.blockedUserIds).toEqual(["usr_carlos"]);

    // Carlos (blocked on pho_2) MUST NOT receive pho_2 in list AND MUST fail direct access check
    const carlosPhotos = getProtectedPhotos("grp_familia", "usr_carlos");
    expect(carlosPhotos.find((p) => p.id === "pho_2")).toBeUndefined();
    expect(canUserAccessPhoto("pho_2", "usr_carlos").allowed).toBe(false);

    // Non-owner Sofía sees pho_2 but NEVER sees blockedUserIds metadata
    const sofiaPhotos = getProtectedPhotos("grp_familia", "usr_sofia");
    const surpriseForSofia = sofiaPhotos.find((p) => p.id === "pho_2");
    expect(surpriseForSofia).toBeDefined();
    expect(surpriseForSofia?.blockedUserIds).toBeUndefined();

    // Signed URL binds viewerUserId and rejects tampering
    const signed = createSignedPhotoUrl({ photoId: "pho_2", viewerUserId: "usr_elena" });
    const parsedUrl = new URL(`http://localhost${signed}`);
    const uid = parsedUrl.searchParams.get("uid")!;
    const exp = Number(parsedUrl.searchParams.get("exp"));
    const sig = parsedUrl.searchParams.get("sig")!;
    expect(verifySignedPhotoParams({ photoId: "pho_2", viewerUserId: uid, exp, sig })).toBe(true);
    expect(
      verifySignedPhotoParams({ photoId: "pho_2", viewerUserId: "usr_carlos", exp, sig })
    ).toBe(false);
  });

  it("publishes agreement only upon 100% participant consensus and blocks outsiders", () => {
    // agr_2 is pending_consent between Elena (approved) and Carlos (pending)
    // Mateo is NOT a participant so Mateo must NOT see agr_2 before publication
    const mateoAgreementsBefore = getVisibleAgreements("grp_familia", "usr_mateo");
    expect(mateoAgreementsBefore.find((a) => a.id === "agr_2")).toBeUndefined();

    // Outsider Mateo trying to vote gets 403
    const outsiderVote = castAgreementVote({
      agreementId: "agr_2",
      userId: "usr_mateo",
      decision: "approved",
    });
    expect(outsiderVote.ok).toBe(false);
    expect(outsiderVote.statusCode).toBe(403);

    // Carlos approves -> reaches 100% consensus -> status becomes published -> visible to Mateo!
    const carlosVote = castAgreementVote({
      agreementId: "agr_2",
      userId: "usr_carlos",
      decision: "approved",
    });
    expect(carlosVote.ok).toBe(true);
    expect(carlosVote.agreementStatus).toBe("published");

    const mateoAgreementsAfter = getVisibleAgreements("grp_familia", "usr_mateo");
    const publishedAgr2 = mateoAgreementsAfter.find((a) => a.id === "agr_2");
    expect(publishedAgr2?.status).toBe("published");
  });

  it("keeps rejected agreements permanently private and never publishes them", () => {
    // Elena rejects agr_3 (proposed by Sofía)
    const vote = castAgreementVote({
      agreementId: "agr_3",
      userId: "usr_elena",
      decision: "rejected",
    });
    expect(vote.ok).toBe(true);
    expect(vote.agreementStatus).toBe("rejected");

    // Carlos (non-participant) must NEVER see rejected agr_3
    const carlosAgreements = getVisibleAgreements("grp_familia", "usr_carlos");
    expect(carlosAgreements.find((a) => a.id === "agr_3")).toBeUndefined();
  });

  it("formats WhatsApp invite deep-link safely", () => {
    const url = buildWhatsAppInviteUrl({
      phone: "+52 55 7711-8822",
      groupName: "Familia Morales",
      inviterName: "Elena",
      inviteUrl: "http://localhost:3000/invite/abc123",
      targetName: "Lucía",
    });
    expect(url.startsWith("https://wa.me/525577118822?text=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("100% opcional");
    expect(decodeURIComponent(url)).toContain("http://localhost:3000/invite/abc123");
  });

  it("resolves public origin behind reverse proxies without leaking localhost", () => {
    // 1. Standard reverse proxy headers (X-Forwarded-Host + X-Forwarded-Proto)
    const req1 = {
      headers: new Headers({
        "x-forwarded-host": "cercadeti.axiacorehub.com",
        "x-forwarded-proto": "https",
        host: "localhost:3000",
      }),
      nextUrl: new URL("https://localhost:3000/api/v1/groups/grp_1/invitations"),
    };
    expect(getPublicOrigin(req1)).toBe("https://cercadeti.axiacorehub.com");

    // 2. Proxy that overwrites Host to localhost:3000 without X-Forwarded-Host (falls back to Referer)
    const req2 = {
      headers: new Headers({
        host: "localhost:3000",
        "x-forwarded-proto": "https",
        referer: "https://cercadeti.axiacorehub.com/groups/grp_1/invites",
      }),
      nextUrl: new URL("https://localhost:3000/api/v1/groups/grp_1/invitations"),
    };
    expect(getPublicOrigin(req2)).toBe("https://cercadeti.axiacorehub.com");

    // 3. Explicit NEXT_PUBLIC_APP_URL overrides everything
    process.env.NEXT_PUBLIC_APP_URL = "https://cercadeti.axiacorehub.com/";
    try {
      expect(getPublicOrigin(req2)).toBe("https://cercadeti.axiacorehub.com");
    } finally {
      delete process.env.NEXT_PUBLIC_APP_URL;
    }

    // 4. Local development still resolves localhost cleanly
    const reqLocal = {
      headers: new Headers({ host: "localhost:3000" }),
      nextUrl: new URL("http://localhost:3000/api/v1/groups/grp_1/invitations"),
    };
    expect(getPublicOrigin(reqLocal)).toBe("http://localhost:3000");
  });

  it("never exposes non-demo users in listDemoUsers()", () => {
    const db = getDb();
    db.prepare(
      "INSERT INTO users (id, auth_provider_id, display_name, email, phone) VALUES (?, ?, ?, ?, ?)"
    ).run("usr_real_1", "magic:real@ejemplo.mx", "Usuario Real Privado", "real@ejemplo.mx", "+52 55 9999 0000");

    const demoUsers = listDemoUsers();
    expect(demoUsers.length).toBe(5);
    expect(demoUsers.every((u) => Boolean(u.auth_provider_id?.startsWith("demo:")))).toBe(true);
    expect(demoUsers.some((u) => u.id === "usr_real_1")).toBe(false);
    expect(demoUsers.some((u) => u.id === "usr_superadmin")).toBe(false);
  });

  it("hashes and verifies passwords with scrypt and validates opaque tokens", () => {
    const hash = hashPassword("MiClaveSegura2026!");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("MiClaveSegura2026!", hash)).toBe(true);
    expect(verifyPassword("ClaveIncorrecta", hash)).toBe(false);
    expect(verifyPassword("cualquiera", null)).toBe(false);

    const { rawToken, tokenHash } = generateOpaqueToken();
    expect(rawToken.length).toBeGreaterThan(20);
    expect(hashToken(rawToken)).toBe(tokenHash);
  });

  it("encodes and verifies superadmin impersonation in JWT", () => {
    const token = signJwt("usr_elena", "elena@cercadeti.app", 3600, "usr_superadmin");
    const decoded = verifyJwt(token);
    expect(decoded?.sub).toBe("usr_elena");
    expect(decoded?.impersonatedBy).toBe("usr_superadmin");
  });

  it("allows authenticated users to set or change their password and rejects wrong current password or demo accounts", async () => {
    const db = getDb();
    db.prepare(
      "INSERT INTO users (id, auth_provider_id, display_name, email, password_hash, email_verified) VALUES (?, ?, ?, ?, ?, 1)"
    ).run("usr_pwd_test", "password:pwd@ejemplo.mx", "Usuario Clave", "pwd@ejemplo.mx", null);

    const token = signJwt("usr_pwd_test", "pwd@ejemplo.mx");

    // 1. User without password can set initial password without currentPassword
    const setRes = await changePasswordPost(
      new NextRequest("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword: "", newPassword: "NuevaClave2026!" }),
      })
    );
    expect(setRes.status).toBe(200);
    const afterSet = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get("usr_pwd_test") as { password_hash: string | null };
    expect(verifyPassword("NuevaClave2026!", afterSet.password_hash)).toBe(true);

    // 2. Wrong currentPassword is rejected
    const wrongRes = await changePasswordPost(
      new NextRequest("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword: "Incorrecta", newPassword: "OtraClave2026!" }),
      })
    );
    expect(wrongRes.status).toBe(400);

    // 3. Valid currentPassword updates password
    const changeRes = await changePasswordPost(
      new NextRequest("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword: "NuevaClave2026!", newPassword: "OtraClave2026!" }),
      })
    );
    expect(changeRes.status).toBe(200);
    const afterChange = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get("usr_pwd_test") as { password_hash: string | null };
    expect(verifyPassword("OtraClave2026!", afterChange.password_hash)).toBe(true);
    expect(verifyPassword("NuevaClave2026!", afterChange.password_hash)).toBe(false);

    // 4. Demo account is rejected
    const demoToken = signJwt("usr_elena", "elena@cercadeti.app");
    const demoRes = await changePasswordPost(
      new NextRequest("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${demoToken}`,
        },
        body: JSON.stringify({ currentPassword: "", newPassword: "DemoPassword2026!" }),
      })
    );
    expect(demoRes.status).toBe(403);
  });

  it("reports Resend delivery success, strips quoted env vars, and surfaces Resend API errors", async () => {
    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.CERCADETI_EMAIL_FROM;
    const origFetch = globalThis.fetch;

    try {
      process.env.RESEND_API_KEY = '"re_test_1234567890"';
      process.env.CERCADETI_EMAIL_FROM = '"CercaDeTi <no-reply@solutions-factory-studio.app>"';

      const cfg = getMailerConfigStatus();
      expect(cfg.resendConfigured).toBe(true);
      expect(cfg.fromAddress).toBe("CercaDeTi <no-reply@solutions-factory-studio.app>");

      // 1. Simulated Resend 403 domain not verified
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            statusCode: 403,
            name: "validation_error",
            message: "The solutions-factory-studio.app domain is not verified.",
          }),
          { status: 403, headers: { "content-type": "application/json" } }
        )
      );

      const failRes = await sendTransactionalEmail({
        to: "ana@ejemplo.mx",
        subject: "Prueba",
        html: "<p>Hola</p>",
        text: "Hola",
      });
      expect(failRes.delivered).toBe(false);
      expect(failRes.provider).toBe("resend");
      expect(failRes.errorStatus).toBe(403);
      expect(failRes.errorCode).toBe("validation_error");
      expect(failRes.errorMessage).toContain("domain is not verified");
      expect(failRes.diagnosticHint).toContain("Verified");

      // 2. Simulated Resend 200 OK
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "msg_resend_ok_01" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      );

      const okRes = await sendTransactionalEmail({
        to: "ana@ejemplo.mx",
        subject: "Prueba",
        html: "<p>Hola</p>",
        text: "Hola",
      });
      expect(okRes.delivered).toBe(true);
      expect(okRes.provider).toBe("resend");
      expect(okRes.messageId).toBe("msg_resend_ok_01");
      expect(okRes.fromAddress).toBe("CercaDeTi <no-reply@solutions-factory-studio.app>");
    } finally {
      globalThis.fetch = origFetch;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.CERCADETI_EMAIL_FROM;
      else process.env.CERCADETI_EMAIL_FROM = prevFrom;
    }
  });

  it("handles CERCADETI_SUPERADMIN_EMAIL updates without PRIMARY KEY collision and seeds demo users reliably", () => {
    const prevEmail = process.env.CERCADETI_SUPERADMIN_EMAIL;
    const prevPass = process.env.CERCADETI_SUPERADMIN_PASSWORD;

    try {
      const freshDb = new DatabaseSync(":memory:");

      // 1. First boot with initial superadmin email creates usr_superadmin_env
      process.env.CERCADETI_SUPERADMIN_EMAIL = "old-admin@cercadeti.com";
      process.env.CERCADETI_SUPERADMIN_PASSWORD = "InitialPassword123!";
      resetDbForTests(freshDb);

      // 2. Seed still populates all 5 demo users even though users count was already 1
      seedDatabaseIfEmpty(freshDb, path.join(os.tmpdir(), "cercadeti-test-uploads-2"));
      expect(listDemoUsers().length).toBe(5);

      // 3. Changing CERCADETI_SUPERADMIN_EMAIL on subsequent restart updates usr_superadmin_env without UNIQUE constraint crash
      process.env.CERCADETI_SUPERADMIN_EMAIL = "admin@cercadeti.com";
      process.env.CERCADETI_SUPERADMIN_PASSWORD = "UpdatedPassword123!";
      expect(() => resetDbForTests(freshDb)).not.toThrow();

      const updatedRow = freshDb
        .prepare("SELECT email, is_superadmin, email_verified FROM users WHERE id = 'usr_superadmin_env'")
        .get() as { email: string; is_superadmin: number; email_verified: number };
      expect(updatedRow.email).toBe("admin@cercadeti.com");
      expect(updatedRow.is_superadmin).toBe(1);
      expect(updatedRow.email_verified).toBe(1);
    } finally {
      if (prevEmail === undefined) delete process.env.CERCADETI_SUPERADMIN_EMAIL;
      else process.env.CERCADETI_SUPERADMIN_EMAIL = prevEmail;
      if (prevPass === undefined) delete process.env.CERCADETI_SUPERADMIN_PASSWORD;
      else process.env.CERCADETI_SUPERADMIN_PASSWORD = prevPass;
    }
  });

  it("masks phone & hides inviteUrl for accepted invitations and detects alreadyMember on public invite", async () => {
    const { GET: getInvitations } = await import("@/app/api/v1/groups/[groupId]/invitations/route");
    const { GET: getPublicInvite } = await import("@/app/api/v1/invitations/[token]/route");
    const { authRegisterSchema, authLoginSchema } = await import("@shared/schemas");

    // 1. Passwords are required in schemas
    expect(authRegisterSchema.safeParse({ displayName: "Ana", email: "ana@ejemplo.mx", password: "" }).success).toBe(false);
    expect(authLoginSchema.safeParse({ email: "ana@ejemplo.mx", password: "" }).success).toBe(false);

    // 2. Mark an invitation as accepted and check history endpoint masks phone and hides URL
    const db = getDb();
    db.prepare(
      "INSERT INTO invitations (id, group_id, invited_by, target_name, target_phone, token, status, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      "inv_accepted_1",
      "grp_familia",
      "usr_elena",
      "Pedro",
      "+52 55 8899 1234",
      "tok_accepted_secret",
      "accepted",
      new Date(Date.now() + 86400000).toISOString()
    );

    const elenaToken = signJwt("usr_elena", "elena@cercadeti.app");
    const listRes = await getInvitations(
      new NextRequest("http://localhost:3000/api/v1/groups/grp_familia/invitations", {
        headers: { authorization: `Bearer ${elenaToken}` },
      }),
      { params: Promise.resolve({ groupId: "grp_familia" }) }
    );
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as {
      invitations: Array<{ id: string; status: string; targetPhone: string; inviteUrl: string; token: string }>;
    };
    const acceptedInv = listData.invitations.find((i) => i.id === "inv_accepted_1");
    expect(acceptedInv?.targetPhone).toBe("•••• 1234");
    expect(acceptedInv?.inviteUrl).toBe("");
    expect(acceptedInv?.token).toBe("");

    const pendingDemoInv = listData.invitations.find((i) => i.status === "pending");
    expect(pendingDemoInv?.targetPhone.startsWith("••••")).toBe(true);

    // 3. Viewing Lucia's pending invite while logged in as Carlos reports targetFirstName & alreadyMember=true
    const carlosToken = signJwt("usr_carlos", "carlos@cercadeti.app");
    const pubRes = await getPublicInvite(
      new NextRequest("http://localhost:3000/api/v1/invitations/familia-morales-lucia-demo", {
        headers: { authorization: `Bearer ${carlosToken}` },
      }),
      { params: Promise.resolve({ token: "familia-morales-lucia-demo" }) }
    );
    expect(pubRes.status).toBe(200);
    const pubData = (await pubRes.json()) as {
      invitation: { targetFirstName?: string; alreadyMember?: boolean; groupId?: string; isDemoInvite?: boolean };
    };
    expect(pubData.invitation.targetFirstName).toBe("Tía Lucía Morales");
    expect(pubData.invitation.alreadyMember).toBe(true);
    expect(pubData.invitation.groupId).toBe("grp_familia");
    expect(pubData.invitation.isDemoInvite).toBe(true);

    // 4. Consistent demo email for Carlos & realistic JPG photos
    const carlosProfile = db
      .prepare("SELECT email FROM contact_profiles WHERE user_id = 'usr_carlos'")
      .get() as { email: string };
    expect(carlosProfile.email).toBe("carlos@cercadeti.app");

    const seedPhoto = db
      .prepare("SELECT storage_path, mime_type FROM photos WHERE id = 'pho_1'")
      .get() as { storage_path: string; mime_type: string };
    expect(seedPhoto.storage_path).toBe("seed-cena-dominical.jpg");
    expect(seedPhoto.mime_type).toBe("image/jpeg");
  });

  it("initializes newly registered users as private by default (is_sharing_enabled = 0, zero visibility rules)", async () => {
    const { POST: registerPost } = await import("@/app/api/v1/auth/register/route");

    const regRes = await registerPost(
      new NextRequest("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName: "Nueva Integrante",
          email: "nueva@ejemplo.mx",
          password: "PasswordSegura2026!",
          groupName: "Mi Grupo Privado",
        }),
      })
    );
    expect(regRes.status).toBe(201);

    const db = getDb();
    const newUser = db
      .prepare("SELECT id, email_verified FROM users WHERE email = 'nueva@ejemplo.mx'")
      .get() as { id: string; email_verified: number };
    expect(newUser.email_verified).toBe(0);

    const profile = db
      .prepare("SELECT is_sharing_enabled FROM contact_profiles WHERE user_id = ?")
      .get(newUser.id) as { is_sharing_enabled: number };
    expect(profile.is_sharing_enabled).toBe(0);

    const visCount = db
      .prepare("SELECT COUNT(*) as c FROM contact_visibility WHERE owner_user_id = ?")
      .get(newUser.id) as { c: number };
    expect(visCount.c).toBe(0);
  });
});
