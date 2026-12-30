import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

function createSampleSvgPhoto(params: {
  title: string;
  subtitle: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  emojiLabel: string;
}): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640" viewBox="0 0 960 640">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${params.bgStart}"/>
      <stop offset="100%" stop-color="${params.bgEnd}"/>
    </linearGradient>
  </defs>
  <rect width="960" height="640" fill="url(#g)"/>
  <circle cx="760" cy="140" r="180" fill="${params.accent}" opacity="0.22"/>
  <circle cx="180" cy="520" r="220" fill="${params.accent}" opacity="0.16"/>
  <rect x="72" y="390" width="816" height="178" rx="28" fill="#ffffff" opacity="0.9"/>
  <text x="112" y="458" font-family="Segoe UI, system-ui, sans-serif" font-size="36" font-weight="700" fill="#1F2937">${params.title}</text>
  <text x="112" y="504" font-family="Segoe UI, system-ui, sans-serif" font-size="22" fill="#4B5563">${params.subtitle}</text>
  <text x="112" y="544" font-family="Segoe UI, system-ui, sans-serif" font-size="16" font-weight="600" fill="#0F766E">CercaDeTi · Almacenamiento privado protegido con URL firmada</text>
  <rect x="72" y="64" width="170" height="44" rx="22" fill="#ffffff" opacity="0.88"/>
  <text x="96" y="92" font-family="Segoe UI, system-ui, sans-serif" font-size="18" font-weight="600" fill="#0F766E">${params.emojiLabel}</text>
</svg>`;
}

export function seedDatabaseIfEmpty(db: DatabaseSync, uploadsDir: string) {
  const row = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
  if (row.count > 0) return;

  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // Write 3 sample private photos to data/uploads/ (never in public/)
  const photoFiles = [
    {
      filename: "seed-cena-dominical.svg",
      svg: createSampleSvgPhoto({
        title: "Cena dominical en casa de mamá",
        subtitle: "Sobremesa familiar con pozole y pastel de elote",
        bgStart: "#FEF3C7",
        bgEnd: "#FDE68A",
        accent: "#D97706",
        emojiLabel: "En familia",
      }),
    },
    {
      filename: "seed-sorpresa-carlos.svg",
      svg: createSampleSvgPhoto({
        title: "Preparando la fiesta sorpresa de Carlos",
        subtitle: "Foto oculta para Carlos para no arruinar la sorpresa",
        bgStart: "#CCFBF1",
        bgEnd: "#99F6E4",
        accent: "#0F766E",
        emojiLabel: "Sorpresa",
      }),
    },
    {
      filename: "seed-parque-abuela.svg",
      svg: createSampleSvgPhoto({
        title: "Caminata matutina en Parque México",
        subtitle: "Doña Carmen y Sofía disfrutando el café de la mañana",
        bgStart: "#E0E7FF",
        bgEnd: "#C7D2FE",
        accent: "#4F46E5",
        emojiLabel: "Recuerdo",
      }),
    },
  ];

  for (const pf of photoFiles) {
    fs.writeFileSync(path.join(uploadsDir, pf.filename), pf.svg, "utf8");
  }

  db.exec("BEGIN");
  try {
    // 1. Users
    const insertUser = db.prepare(`
      INSERT INTO users (id, auth_provider_id, display_name, email, phone, avatar_url)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertUser.run("usr_elena", "demo:elena", "Elena Morales", "elena@cercadeti.app", "+52 55 1234 5678", null);
    insertUser.run("usr_carlos", "demo:carlos", "Carlos Morales", "carlos@cercadeti.app", "+52 55 2345 6789", null);
    insertUser.run("usr_sofia", "demo:sofia", "Sofía Herrera", "sofia@cercadeti.app", "+52 55 3456 7890", null);
    insertUser.run("usr_mateo", "demo:mateo", "Mateo Morales", "mateo@cercadeti.app", "+52 55 4567 8901", null);
    insertUser.run("usr_carmen", "demo:carmen", "Doña Carmen Morales", "carmen@cercadeti.app", "+52 55 5678 9012", null);

    // 2. Groups
    const insertGroup = db.prepare(`
      INSERT INTO groups (id, name, description, created_by)
      VALUES (?, ?, ?, ?)
    `);
    insertGroup.run(
      "grp_familia",
      "Familia Morales y Cercanos",
      "Grupo privado para cuidarnos, coordinar citas médicas de mamá y compartir recuerdos seguros.",
      "usr_elena"
    );
    insertGroup.run(
      "grp_vecinos",
      "Vecinos Calle Cedro",
      "Apoyo vecinal de emergencia, entregas y avisos importantes de la cuadra.",
      "usr_elena"
    );

    // 3. Group Members
    const insertMember = db.prepare(`
      INSERT INTO group_members (group_id, user_id, role)
      VALUES (?, ?, ?)
    `);
    insertMember.run("grp_familia", "usr_elena", "admin");
    insertMember.run("grp_familia", "usr_carlos", "member");
    insertMember.run("grp_familia", "usr_sofia", "member");
    insertMember.run("grp_familia", "usr_mateo", "member");
    insertMember.run("grp_familia", "usr_carmen", "member");

    insertMember.run("grp_vecinos", "usr_elena", "admin");
    insertMember.run("grp_vecinos", "usr_sofia", "member");
    insertMember.run("grp_vecinos", "usr_carlos", "member");

    // 4. Contact Profiles (Sensitive data)
    const insertProfile = db.prepare(`
      INSERT INTO contact_profiles (
        user_id, is_sharing_enabled, full_name, phone, email,
        address_text, address_lat, address_lng, emergency_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertProfile.run(
      "usr_elena",
      1,
      "Elena Morales Domínguez",
      "+52 55 1234 5678",
      "elena.morales@ejemplo.mx",
      "Calle Cedro 214, Col. Santa María la Ribera, CDMX",
      19.4494,
      -99.1566,
      "Llave de repuesto con Sofía. Alergia a penicilina."
    );
    insertProfile.run(
      "usr_carlos",
      1,
      "Carlos Morales Domínguez",
      "+52 55 2345 6789",
      "carlos.m@ejemplo.mx",
      "Av. Álvaro Obregón 145, Depto 4B, Roma Norte, CDMX",
      19.4175,
      -99.1626,
      "Disponible después de las 18:00 para emergencias en auto."
    );
    insertProfile.run(
      "usr_sofia",
      1,
      "Sofía Herrera Luna",
      "+52 55 3456 7890",
      "sofia.herrera@ejemplo.mx",
      "Calle Cedro 220, Casa 2, Col. Santa María la Ribera, CDMX",
      19.4498,
      -99.1561,
      "Contacto alterno: 55 9876 5432."
    );
    // Mateo opts OUT of sharing completely (is_sharing_enabled = 0)
    insertProfile.run(
      "usr_mateo",
      0,
      "Mateo Morales",
      "+52 55 4567 8901",
      "mateo@ejemplo.mx",
      "Privada de los Pinos 18, Coyoacán, CDMX",
      19.3467,
      -99.1617,
      null
    );
    insertProfile.run(
      "usr_carmen",
      1,
      "Carmen Domínguez Vda. de Morales",
      "+52 55 5678 9012",
      "carmen.morales@ejemplo.mx",
      "Calle Fresno 88, Col. Santa María la Ribera, CDMX",
      19.4472,
      -99.1583,
      "Hipertensión leve controlada (Losartán 50mg). Médico: Dr. Ruiz (55 8811 2233)."
    );

    // 5. Granular Contact Visibility (Allowlist per group)
    const insertVis = db.prepare(`
      INSERT INTO contact_visibility (
        owner_user_id, viewer_user_id, group_id,
        can_view_address, can_view_phone, can_view_email
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);

    const famMembers = ["usr_elena", "usr_carlos", "usr_sofia", "usr_mateo", "usr_carmen"];

    // Elena shares everything with everyone in Familia
    for (const viewer of famMembers) {
      if (viewer !== "usr_elena") {
        insertVis.run("usr_elena", viewer, "grp_familia", 1, 1, 1);
      }
    }
    // Doña Carmen shares everything with everyone in Familia
    for (const viewer of famMembers) {
      if (viewer !== "usr_carmen") {
        insertVis.run("usr_carmen", viewer, "grp_familia", 1, 1, 1);
      }
    }
    // Carlos shares with Elena, Sofía, Doña Carmen — NOT with Mateo (demonstrates allowlist without friction)
    insertVis.run("usr_carlos", "usr_elena", "grp_familia", 1, 1, 1);
    insertVis.run("usr_carlos", "usr_sofia", "grp_familia", 0, 1, 1); // Only phone & email, no address
    insertVis.run("usr_carlos", "usr_carmen", "grp_familia", 1, 1, 1);

    // Sofía shares everything with Elena & Doña Carmen; only phone with Carlos; nothing with Mateo
    insertVis.run("usr_sofia", "usr_elena", "grp_familia", 1, 1, 1);
    insertVis.run("usr_sofia", "usr_carmen", "grp_familia", 1, 1, 1);
    insertVis.run("usr_sofia", "usr_carlos", "grp_familia", 0, 1, 0);

    // Vecinos group: Elena and Sofía share with each other
    insertVis.run("usr_elena", "usr_sofia", "grp_vecinos", 1, 1, 1);
    insertVis.run("usr_sofia", "usr_elena", "grp_vecinos", 1, 1, 1);
    insertVis.run("usr_elena", "usr_carlos", "grp_vecinos", 0, 1, 1);

    // 6. WhatsApp Invitations
    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const insertInvite = db.prepare(`
      INSERT INTO invitations (id, group_id, invited_by, target_name, target_phone, token, status, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertInvite.run(
      "inv_1",
      "grp_familia",
      "usr_elena",
      "Tía Lucía Morales",
      "+52 55 7711 8822",
      "familia-morales-lucia-demo",
      "pending",
      futureDate
    );
    insertInvite.run(
      "inv_2",
      "grp_familia",
      "usr_elena",
      "Primo Diego",
      "+52 55 6622 9933",
      "familia-morales-diego-demo",
      "pending",
      futureDate
    );
    insertInvite.run(
      "inv_3",
      "grp_familia",
      "usr_carlos",
      "Sofía Herrera",
      "+52 55 3456 7890",
      "familia-morales-sofia-accepted",
      "accepted",
      futureDate
    );
    insertInvite.run(
      "inv_4",
      "grp_familia",
      "usr_elena",
      "Tío Roberto",
      "+52 55 4411 2200",
      "familia-morales-roberto-expired",
      "expired",
      pastDate
    );

    // 7. Conversations & Participants
    const insertConv = db.prepare(`
      INSERT INTO conversations (id, group_id, type, title)
      VALUES (?, ?, ?, ?)
    `);
    insertConv.run("conv_fam_group", "grp_familia", "group", "Chat General · Familia Morales");
    insertConv.run("conv_elena_carlos", "grp_familia", "direct", null);
    insertConv.run("conv_elena_sofia", "grp_familia", "direct", null);
    insertConv.run("conv_vecinos_group", "grp_vecinos", "group", "Chat Vecinos Calle Cedro");

    const insertPart = db.prepare(`
      INSERT INTO conversation_participants (conversation_id, user_id)
      VALUES (?, ?)
    `);
    for (const m of famMembers) {
      insertPart.run("conv_fam_group", m);
    }
    insertPart.run("conv_elena_carlos", "usr_elena");
    insertPart.run("conv_elena_carlos", "usr_carlos");
    insertPart.run("conv_elena_sofia", "usr_elena");
    insertPart.run("conv_elena_sofia", "usr_sofia");

    insertPart.run("conv_vecinos_group", "usr_elena");
    insertPart.run("conv_vecinos_group", "usr_sofia");
    insertPart.run("conv_vecinos_group", "usr_carlos");

    // 8. Messages (text + call_summary)
    const insertMsg = db.prepare(`
      INSERT INTO messages (id, conversation_id, sender_id, kind, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertMsg.run(
      "msg_1",
      "conv_fam_group",
      "usr_elena",
      "text",
      "¡Hola familia! Ya quedó listo nuestro espacio en CercaDeTi. Recuerden que cada quien elige qué datos compartir en el directorio.",
      new Date(Date.now() - 48 * 3600 * 1000).toISOString()
    );
    insertMsg.run(
      "msg_2",
      "conv_fam_group",
      "usr_carmen",
      "text",
      "Qué tranquilidad tener todo en un solo lugar. Ya dejé el teléfono del Dr. Ruiz en mis notas de emergencia.",
      new Date(Date.now() - 46 * 3600 * 1000).toISOString()
    );
    insertMsg.run(
      "msg_3",
      "conv_elena_carlos",
      "usr_elena",
      "call_summary",
      "Llamada de 14 min (Elena y Carlos): Revisamos los turnos para llevar a mamá a su revisión de cardiología el primer martes de cada mes. Elena lleva en meses pares y Carlos en meses impares.",
      new Date(Date.now() - 12 * 3600 * 1000).toISOString()
    );
    insertMsg.run(
      "msg_4",
      "conv_elena_carlos",
      "usr_carlos",
      "text",
      "Perfecto Elena, me parece súper justo. ¿Lo proponemos como acuerdo al Muro Común para que quede confirmado?",
      new Date(Date.now() - 11 * 3600 * 1000).toISOString()
    );
    insertMsg.run(
      "msg_5",
      "conv_elena_sofia",
      "usr_sofia",
      "text",
      "Oye Elena, ya subí la foto de los preparativos de la sorpresa de Carlos y lo dejé bloqueado para que no la vea 😉",
      new Date(Date.now() - 5 * 3600 * 1000).toISOString()
    );

    // 9. Agreements & Approvals (Consensus Engine)
    const insertAgreement = db.prepare(`
      INSERT INTO agreements (
        id, group_id, source_conversation_id, source_message_id,
        proposed_by, title, summary, status, published_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertApproval = db.prepare(`
      INSERT INTO agreement_approvals (agreement_id, user_id, decision, decided_at)
      VALUES (?, ?, ?, ?)
    `);

    // Agreement 1: Published (Consensus reached!)
    const publishedAt1 = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
    insertAgreement.run(
      "agr_1",
      "grp_familia",
      "conv_fam_group",
      "msg_2",
      "usr_elena",
      "Protocolo de contacto de emergencia para Doña Carmen",
      "En caso de cualquier imprevisto con mamá, primero se avisa en el chat general, Sofía acude primero por vivir a dos cuadras y Elena coordina con el Dr. Ruiz.",
      "published",
      publishedAt1,
      new Date(Date.now() - 40 * 3600 * 1000).toISOString()
    );
    insertApproval.run("agr_1", "usr_elena", "approved", publishedAt1);
    insertApproval.run("agr_1", "usr_sofia", "approved", publishedAt1);
    insertApproval.run("agr_1", "usr_carmen", "approved", publishedAt1);

    // Agreement 2: Pending consent between Elena (approved) and Carlos (pending)
    insertAgreement.run(
      "agr_2",
      "grp_familia",
      "conv_elena_carlos",
      "msg_3",
      "usr_elena",
      "Turnos mensuales de consulta médica de mamá",
      "Elena acompaña a Doña Carmen a consulta los meses pares y Carlos los meses impares, confirmando el horario dos días antes.",
      "pending_consent",
      null,
      new Date(Date.now() - 10 * 3600 * 1000).toISOString()
    );
    insertApproval.run("agr_2", "usr_elena", "approved", new Date(Date.now() - 10 * 3600 * 1000).toISOString());
    insertApproval.run("agr_2", "usr_carlos", "pending", null);

    // Agreement 3: Pending consent where Elena still needs to vote (proposed by Sofía)
    insertAgreement.run(
      "agr_3",
      "grp_familia",
      "conv_elena_sofia",
      "msg_5",
      "usr_sofia",
      "Cooperación para el pastel y comida de cumpleaños de Carlos",
      "Sofía encarga el pastel, Elena organiza la comida en casa de mamá el sábado a las 14:00 y dividimos el gasto a partes iguales.",
      "pending_consent",
      null,
      new Date(Date.now() - 3 * 3600 * 1000).toISOString()
    );
    insertApproval.run("agr_3", "usr_sofia", "approved", new Date(Date.now() - 3 * 3600 * 1000).toISOString());
    insertApproval.run("agr_3", "usr_elena", "pending", null);

    // 10. Photos & Selective Denylist (photo_blocks)
    const insertPhoto = db.prepare(`
      INSERT INTO photos (id, group_id, uploader_id, storage_path, mime_type, caption, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertPhoto.run(
      "pho_1",
      "grp_familia",
      "usr_elena",
      "seed-cena-dominical.svg",
      "image/svg+xml",
      "Cena dominical en casa de mamá — qué bonito ver a todos reunidos.",
      new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    );
    insertPhoto.run(
      "pho_2",
      "grp_familia",
      "usr_elena",
      "seed-sorpresa-carlos.svg",
      "image/svg+xml",
      "Ideas de decoración para la sorpresa de Carlos (oculta para él).",
      new Date(Date.now() - 6 * 3600 * 1000).toISOString()
    );
    insertPhoto.run(
      "pho_3",
      "grp_familia",
      "usr_sofia",
      "seed-parque-abuela.svg",
      "image/svg+xml",
      "Caminata matutina con Doña Carmen en el parque.",
      new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    );

    const insertPhotoBlock = db.prepare(`
      INSERT INTO photo_blocks (photo_id, blocked_user_id)
      VALUES (?, ?)
    `);
    // Carlos is blocked from seeing pho_2 (his surprise party!)
    insertPhotoBlock.run("pho_2", "usr_carlos");
    // Mateo is blocked from seeing pho_3
    insertPhotoBlock.run("pho_3", "usr_mateo");

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
