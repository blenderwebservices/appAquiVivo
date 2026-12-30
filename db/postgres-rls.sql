-- CercaDeTi — Esquema Relacional PostgreSQL / Supabase con Row-Level Security (RLS)
-- Listo para migrar desde SQLite local a PostgreSQL / Supabase sin cambiar contratos API.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_provider_id TEXT UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE group_members (
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')) DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_name TEXT,
  target_phone TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'declined', 'expired')) DEFAULT 'pending',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contact_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  is_sharing_enabled BOOLEAN NOT NULL DEFAULT false,
  full_name TEXT,
  phone TEXT,
  email TEXT,
  address_text TEXT,
  address_lat DOUBLE PRECISION,
  address_lng DOUBLE PRECISION,
  emergency_notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contact_visibility (
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  can_view_address BOOLEAN NOT NULL DEFAULT false,
  can_view_phone BOOLEAN NOT NULL DEFAULT false,
  can_view_email BOOLEAN NOT NULL DEFAULT false,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_user_id, viewer_user_id, group_id)
);

CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('direct', 'group')),
  title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE conversation_participants (
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ,
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'call_summary')) DEFAULT 'text',
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  source_conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  source_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  proposed_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_consent', 'published', 'rejected')) DEFAULT 'pending_consent',
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE agreement_approvals (
  agreement_id UUID NOT NULL REFERENCES agreements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  decided_at TIMESTAMPTZ,
  PRIMARY KEY (agreement_id, user_id)
);

CREATE TABLE photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE photo_blocks (
  photo_id UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  blocked_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (photo_id, blocked_user_id)
);

-- ============================================================================
-- ROW-LEVEL SECURITY (Principio de Denegación por Defecto)
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_visibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE agreement_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE photo_blocks ENABLE ROW LEVEL SECURITY;

-- 1. Directorio (Allowlist granular + Opt-in)
CREATE POLICY contact_profiles_select_allowlist ON contact_profiles
  FOR SELECT USING (
    auth.uid() = user_id
    OR (
      is_sharing_enabled = true
      AND EXISTS (
        SELECT 1 FROM contact_visibility cv
        WHERE cv.owner_user_id = contact_profiles.user_id
          AND cv.viewer_user_id = auth.uid()
          AND (cv.can_view_address OR cv.can_view_phone OR cv.can_view_email)
      )
    )
  );

CREATE POLICY contact_profiles_manage_own ON contact_profiles
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY contact_visibility_manage_own ON contact_visibility
  FOR ALL USING (auth.uid() = owner_user_id) WITH CHECK (auth.uid() = owner_user_id);

-- 2. Muro de Acuerdos (Consenso explícito)
CREATE POLICY agreements_select_consented ON agreements
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM group_members gm
      WHERE gm.group_id = agreements.group_id AND gm.user_id = auth.uid()
    )
    AND (
      status = 'published'
      OR EXISTS (
        SELECT 1 FROM agreement_approvals aa
        WHERE aa.agreement_id = agreements.id AND aa.user_id = auth.uid()
      )
    )
  );

CREATE POLICY agreement_approvals_update_own ON agreement_approvals
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Trigger transaccional: publica automáticamente cuando el 100% aprueba o rechaza en cualquier rechazo
CREATE OR REPLACE FUNCTION trg_recalculate_agreement_consensus()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_total INT;
  v_approved INT;
  v_rejected INT;
BEGIN
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE decision = 'approved'),
    COUNT(*) FILTER (WHERE decision = 'rejected')
  INTO v_total, v_approved, v_rejected
  FROM agreement_approvals
  WHERE agreement_id = NEW.agreement_id;

  IF v_rejected > 0 THEN
    UPDATE agreements SET status = 'rejected'
    WHERE id = NEW.agreement_id AND status = 'pending_consent';
  ELSIF v_total > 0 AND v_approved = v_total THEN
    UPDATE agreements SET status = 'published', published_at = now()
    WHERE id = NEW.agreement_id AND status = 'pending_consent';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER agreement_approvals_consensus_trigger
AFTER UPDATE OF decision ON agreement_approvals
FOR EACH ROW EXECUTE FUNCTION trg_recalculate_agreement_consensus();

-- 3. Galería de Fotos (Denylist granular)
CREATE POLICY photos_select_not_blocked ON photos
  FOR SELECT USING (
    group_id IN (SELECT group_id FROM group_members WHERE user_id = auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM photo_blocks pb
      WHERE pb.photo_id = photos.id AND pb.blocked_user_id = auth.uid()
    )
  );

CREATE POLICY photo_blocks_owner_only ON photo_blocks
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM photos p
      WHERE p.id = photo_blocks.photo_id AND p.uploader_id = auth.uid()
    )
  );
