/**
 * Sanitizes a phone number to digits-only for https://wa.me/{phone}
 */
export function sanitizePhoneForWhatsApp(rawPhone: string): string {
  return rawPhone.replace(/[^\d]/g, "");
}

/**
 * Builds a pre-filled WhatsApp invite URL with a unique invite token.
 */
export function buildWhatsAppInviteUrl(params: {
  phone: string;
  groupName: string;
  inviterName: string;
  inviteUrl: string;
  targetName?: string | null;
}): string {
  const digits = sanitizePhoneForWhatsApp(params.phone);
  const greeting = params.targetName ? `Hola ${params.targetName}, ` : "Hola, ";
  const message =
    `${greeting}te invito a unirte a "${params.groupName}" en CercaDeTi ` +
    `para mantenernos en contacto y cuidarnos mutuamente. ` +
    `Compartir tus datos es 100% opcional y tú eliges quién puede verlos.\n\n` +
    `Únete aquí: ${params.inviteUrl}`;

  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Builds a Google Maps link from coordinates or free-text address.
 */
export function buildGoogleMapsUrl(
  addressText?: string | null,
  lat?: number | null,
  lng?: number | null
): string | null {
  if (typeof lat === "number" && typeof lng === "number") {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  if (addressText && addressText.trim().length > 0) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText.trim())}`;
  }
  return null;
}
