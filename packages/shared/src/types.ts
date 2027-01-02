export type GroupRole = "admin" | "member";
export type InvitationStatus = "pending" | "accepted" | "declined" | "expired";
export type ConversationType = "direct" | "group";
export type MessageKind = "text" | "call_summary";
export type AgreementStatus = "pending_consent" | "published" | "rejected";
export type ApprovalDecision = "pending" | "approved" | "rejected";

export interface User {
  id: string;
  auth_provider_id: string | null;
  display_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  email_verified?: boolean;
  is_superadmin?: boolean;
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: string;
  role?: GroupRole;
  member_count?: number;
}

export interface ContactProfile {
  user_id: string;
  is_sharing_enabled: boolean;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  address_text: string | null;
  address_lat: number | null;
  address_lng: number | null;
  emergency_notes: string | null;
  updated_at: string;
}

export interface ContactVisibilityRule {
  viewer_user_id: string;
  can_view_address: boolean;
  can_view_phone: boolean;
  can_view_email: boolean;
}

export interface DirectoryMemberDTO {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  role: GroupRole;
  isSelf: boolean;
  /** True when the viewer has no visible contact fields (never reveals whether unconfigured or restricted) */
  isPrivate: boolean;
  contact: {
    fullName: string | null;
    phone: string | null;
    email: string | null;
    addressText: string | null;
    addressLat: number | null;
    addressLng: number | null;
    emergencyNotes: string | null;
  } | null;
}

export interface InvitationDTO {
  id: string;
  groupId: string;
  invitedBy: string;
  invitedByName: string;
  targetName: string | null;
  targetPhone: string;
  token: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  inviteUrl: string;
  whatsappUrl: string;
}

export interface InvitationPublicDTO {
  token: string;
  groupName: string;
  groupDescription: string | null;
  inviterFirstName: string;
  targetFirstName?: string | null;
  alreadyMember?: boolean;
  groupId?: string;
  isDemoInvite?: boolean;
  status: InvitationStatus;
  isExpired: boolean;
}

export interface ConversationDTO {
  id: string;
  groupId: string;
  type: ConversationType;
  title: string;
  createdAt: string;
  participants: Array<{
    userId: string;
    displayName: string;
    avatarUrl: string | null;
  }>;
  lastMessage: {
    id: string;
    kind: MessageKind;
    content: string;
    senderName: string;
    createdAt: string;
  } | null;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  kind: MessageKind;
  content: string;
  createdAt: string;
}

export interface AgreementApprovalDTO {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  decision: ApprovalDecision;
  decidedAt: string | null;
}

export interface AgreementDTO {
  id: string;
  groupId: string;
  sourceConversationId: string | null;
  sourceMessageId: string | null;
  proposedBy: string;
  proposedByName: string;
  title: string;
  summary: string;
  status: AgreementStatus;
  publishedAt: string | null;
  createdAt: string;
  approvals: AgreementApprovalDTO[];
  myDecision: ApprovalDecision | null;
}

export interface PhotoDTO {
  id: string;
  groupId: string;
  uploaderId: string;
  uploaderName: string;
  uploaderAvatar: string | null;
  caption: string | null;
  createdAt: string;
  signedUrl: string;
  isOwner: boolean;
  /** Only populated when viewer is the uploader; omitted/empty for everyone else */
  blockedUserIds?: string[];
  blockedCount?: number;
}
