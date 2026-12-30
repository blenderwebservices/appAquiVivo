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

export const authLoginSchema = z.object({
  email: z.string().trim().email("Ingresa un correo válido"),
  displayName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  inviteToken: z.string().trim().optional(),
});

export const demoSwitchSchema = z.object({
  userId: z.string().min(1),
});
