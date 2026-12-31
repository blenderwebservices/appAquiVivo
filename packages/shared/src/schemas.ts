import { z } from "zod";

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80),
  description: z.string().trim().max(240).optional().nullable(),
});

export const createInvitationSchema = z.object({
  targetName: z.string().trim().min(1).max(80).optional().nullable(),
  targetPhone: z
    .string()
    .trim()
    .min(7, "Ingresa un teléfono válido")
    .max(25),
  expiresInDays: z.number().int().min(1).max(30).optional().default(7),
});

export const updateProfileSchema = z.object({
  isSharingEnabled: z.boolean(),
  fullName: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("Correo electrónico inválido")
    .max(120)
    .optional()
    .nullable()
    .or(z.literal("")),
  addressText: z.string().trim().max(250).optional().nullable(),
  addressLat: z.number().min(-90).max(90).optional().nullable(),
  addressLng: z.number().min(-180).max(180).optional().nullable(),
  emergencyNotes: z.string().trim().max(300).optional().nullable(),
});

export const visibilityRuleSchema = z.object({
  viewerUserId: z.string().min(1),
  canViewAddress: z.boolean(),
  canViewPhone: z.boolean(),
  canViewEmail: z.boolean(),
});

export const updateVisibilitySchema = z.object({
  rules: z.array(visibilityRuleSchema),
});

export const createConversationSchema = z.object({
  type: z.enum(["direct", "group"]).default("direct"),
  participantUserId: z.string().min(1).optional(),
});

export const createMessageSchema = z.object({
  kind: z.enum(["text", "call_summary"]).default("text"),
  content: z.string().trim().min(1, "El mensaje no puede estar vacío").max(2000),
});

export const createAgreementSchema = z.object({
  sourceConversationId: z.string().min(1),
  sourceMessageId: z.string().min(1).optional().nullable(),
  title: z.string().trim().min(3, "Título demasiado corto").max(140),
  summary: z.string().trim().min(5, "Resumen demasiado corto").max(1000),
  participantUserIds: z.array(z.string().min(1)).optional(),
});

export const voteAgreementSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
});

export const createPhotoSchema = z.object({
  storagePath: z.string().min(1),
  caption: z.string().trim().max(300).optional().nullable(),
  blockedUserIds: z.array(z.string().min(1)).default([]),
});

export const updatePhotoBlocksSchema = z.object({
  blockedUserIds: z.array(z.string().min(1)),
});

export const updatePhotoSchema = z.object({
  caption: z.string().trim().max(300).optional().nullable(),
  blockedUserIds: z.array(z.string().min(1)).optional(),
});

export const authRegisterSchema = z.object({
  displayName: z.string().trim().min(2, "Ingresa tu nombre (mínimo 2 caracteres)").max(80),
  email: z.string().trim().email("Ingresa un correo válido"),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(128, "Contraseña demasiado larga")
    .optional()
    .nullable()
    .or(z.literal("")),
  phone: z.string().trim().max(30).optional(),
  groupName: z.string().trim().min(2).max(80).optional(),
  inviteToken: z.string().trim().optional(),
});

export const authLoginSchema = z.object({
  email: z.string().trim().email("Ingresa un correo válido"),
  password: z.string().max(128).optional().nullable().or(z.literal("")),
});

export const authVerifyEmailSchema = z.object({
  token: z.string().trim().min(10, "Token de verificación inválido"),
});

export const authResendVerificationSchema = z.object({
  email: z.string().trim().email("Ingresa un correo válido"),
  inviteToken: z.string().trim().optional(),
});

export const authForgotPasswordSchema = z.object({
  email: z.string().trim().email("Ingresa un correo válido"),
});

export const authResetPasswordSchema = z.object({
  token: z.string().trim().min(10, "Token de recuperación inválido"),
  password: z
    .string()
    .min(8, "La nueva contraseña debe tener al menos 8 caracteres")
    .max(128, "Contraseña demasiado larga"),
});

export const authChangePasswordSchema = z.object({
  currentPassword: z.string().max(128).optional().nullable().or(z.literal("")),
  newPassword: z
    .string()
    .min(8, "La nueva contraseña debe tener al menos 8 caracteres")
    .max(128, "Contraseña demasiado larga"),
});

export const adminImpersonateSchema = z.object({
  userId: z.string().min(1),
});

export const adminUpdatePermissionsSchema = z.object({
  emailVerified: z.boolean().optional(),
  isSharingEnabled: z.boolean().optional(),
  groupRoles: z
    .array(
      z.object({
        groupId: z.string().min(1),
        role: z.enum(["admin", "member"]),
      })
    )
    .optional(),
  visibilityRules: z
    .array(
      z.object({
        groupId: z.string().min(1),
        viewerUserId: z.string().min(1),
        canViewAddress: z.boolean(),
        canViewPhone: z.boolean(),
        canViewEmail: z.boolean(),
      })
    )
    .optional(),
});

export const demoSwitchSchema = z.object({
  userId: z.string().min(1),
});
