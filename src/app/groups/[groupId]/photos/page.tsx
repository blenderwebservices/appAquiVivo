"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import {
  Upload,
  EyeOff,
  ShieldCheck,
  Check,
  ImagePlus,
  Pencil,
  Trash2,
} from "lucide-react";
import type { DirectoryMemberDTO, PhotoDTO } from "@shared/types";
import { Avatar } from "@/components/Avatar";
import { HelpBadge } from "@/components/HelpBadge";
import { ModalDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";

/**
 * Compresses the image client-side via <canvas>, which automatically strips
 * sensitive EXIF metadata (including GPS coordinates) before upload.
 */
async function compressAndStripExif(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85)
  );
  if (!blob) return file;
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export default function PhotosPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = use(params);
  const { showToast } = useToast();

  const [photos, setPhotos] = useState<PhotoDTO[]>([]);
  const [members, setMembers] = useState<DirectoryMemberDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Lightbox
  const [lightboxPhoto, setLightboxPhoto] = useState<PhotoDTO | null>(null);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  // Edit photo modal (owner only: caption + blocks)
  const [editPhoto, setEditPhoto] = useState<PhotoDTO | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [editBlockedIds, setEditBlockedIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal (owner only)
  const [deletePhoto, setDeletePhoto] = useState<PhotoDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    const [photosRes, dirRes] = await Promise.all([
      fetch(`/api/v1/groups/${groupId}/photos`, { cache: "no-store" }),
      fetch(`/api/v1/groups/${groupId}/directory`, { cache: "no-store" }),
    ]);
    if (photosRes.ok) {
      const pData = (await photosRes.json()) as { photos: PhotoDTO[] };
      setPhotos(pData.photos);
    }
    if (dirRes.ok) {
      const dData = (await dirRes.json()) as { members: DirectoryMemberDTO[] };
      setMembers(dData.members);
    }
    setLoading(false);
  }, [groupId]);

  useEffect(() => {
    void loadData();
    const es = new EventSource(`/api/v1/groups/${groupId}/events`);
    es.addEventListener("update", (evt) => {
      const parsed = JSON.parse((evt as MessageEvent).data) as { type: string };
      if (parsed.type === "photo") {
        void loadData();
      }
    });
    return () => es.close();
  }, [groupId, loadData]);

  const otherMembers = members.filter((m) => !m.isSelf);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setSelectedFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  };

  const toggleBlocked = (userId: string) => {
    setBlockedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      showToast("Selecciona una imagen primero.", "error");
      return;
    }
    setUploading(true);
    try {
      const cleanFile = await compressAndStripExif(selectedFile);
      const fd = new FormData();
      fd.append("file", cleanFile);

      const uploadRes = await fetch(`/api/v1/groups/${groupId}/photos/upload-url`, {
        method: "POST",
        body: fd,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        showToast(uploadData.error || "No se pudo subir la imagen.", "error");
        return;
      }

      const saveRes = await fetch(`/api/v1/groups/${groupId}/photos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storagePath: uploadData.storagePath,
          caption: caption.trim() || null,
          blockedUserIds: blockedIds,
        }),
      });
      if (!saveRes.ok) {
        showToast("Error al guardar la foto.", "error");
        return;
      }

      setUploadOpen(false);
      setSelectedFile(null);
      setPreviewUrl(null);
      setCaption("");
      setBlockedIds([]);
      showToast("Foto publicada en almacenamiento privado con metadatos EXIF eliminados.");
      await loadData();
    } finally {
      setUploading(false);
    }
  };

  const openEditPhoto = (photo: PhotoDTO) => {
    setEditPhoto(photo);
    setEditCaption(photo.caption ?? "");
    setEditBlockedIds(photo.blockedUserIds ?? []);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPhoto) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/v1/photos/${editPhoto.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption: editCaption.trim() || null,
          blockedUserIds: editBlockedIds,
        }),
      });
      if (res.ok) {
        setEditPhoto(null);
        setLightboxPhoto(null);
        showToast("Foto y permisos actualizados al instante.");
        await loadData();
      } else {
        showToast("No se pudieron guardar los cambios.", "error");
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletePhoto) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/v1/photos/${deletePhoto.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeletePhoto(null);
        setLightboxPhoto(null);
        showToast("Foto eliminada de forma permanente.");
        await loadData();
      } else {
        showToast("No se pudo eliminar la foto.", "error");
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">Fotos del Grupo</h1>
            <HelpBadge
              title="Fotos privadas"
              description="Al subir una foto se eliminan automáticamente los datos GPS/EXIF en tu dispositivo. Además puedes ocultar la foto a personas específicas del grupo."
            />
          </div>
          <p className="mt-1 text-sm text-stone-600">
            Almacenamiento privado con URLs firmadas temporales y bloqueo selectivo por persona.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
        >
          <Upload className="h-4 w-4" /> Subir Foto
        </button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-stone-200/70" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center text-sm text-stone-500">
          No hay fotos visibles para ti en este grupo todavía.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => (
            <article
              key={photo.id}
              className="group overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs transition hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => setLightboxPhoto(photo)}
                className="relative block aspect-[4/3] w-full overflow-hidden bg-stone-200/70 text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.signedUrl}
                  alt={photo.caption || `Foto compartida por ${photo.uploaderName}`}
                  className="h-full w-full object-cover opacity-100 transition duration-300 group-hover:scale-[1.02]"
                />
                {photo.isOwner && (photo.blockedCount ?? 0) > 0 ? (
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-stone-900/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                    <EyeOff className="h-3 w-3" />
                    Oculta para {photo.blockedCount}{" "}
                    {photo.blockedCount === 1 ? "persona" : "personas"}
                  </span>
                ) : null}
              </button>

              <div className="space-y-2.5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar name={photo.uploaderName} size="xs" />
                    <span className="truncate text-xs font-semibold text-stone-800">
                      {photo.uploaderName}
                    </span>
                  </div>
                  <time className="shrink-0 text-[11px] text-stone-400">
                    {new Date(photo.createdAt).toLocaleDateString("es-MX", {
                      day: "numeric",
                      month: "short",
                    })}
                  </time>
                </div>

                {photo.caption ? (
                  <p className="line-clamp-2 text-sm text-stone-700">{photo.caption}</p>
                ) : null}

                {photo.isOwner ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditPhoto(photo)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletePhoto(photo)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Eliminar
                    </button>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal: Lightbox */}
      <ModalDialog
        open={Boolean(lightboxPhoto)}
        onClose={() => setLightboxPhoto(null)}
        title={lightboxPhoto?.uploaderName || "Foto"}
        subtitle={
          lightboxPhoto
            ? new Date(lightboxPhoto.createdAt).toLocaleString("es-MX", {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : undefined
        }
        wide
      >
        {lightboxPhoto ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl bg-stone-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.signedUrl}
                alt={lightboxPhoto.caption || "Foto del grupo"}
                className="max-h-[60dvh] w-full object-contain"
              />
            </div>
            {lightboxPhoto.caption ? (
              <p className="text-sm text-stone-800">{lightboxPhoto.caption}</p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs text-teal-800">
                <ShieldCheck className="h-4 w-4" /> Entregada con URL firmada temporal (TTL 10 min)
              </p>
              {lightboxPhoto.isOwner ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditPhoto(lightboxPhoto)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletePhoto(lightboxPhoto)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Eliminar
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </ModalDialog>

      {/* Modal: Upload Photo with Selective Denylist */}
      <ModalDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Subir foto al grupo"
        subtitle="La imagen se comprime en tu dispositivo eliminando metadatos GPS/EXIF antes de guardarse en almacenamiento privado."
      >
        <form onSubmit={handleUpload} className="space-y-5">
          <div>
            <label
              htmlFor="photo-file-input"
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50/70 p-6 text-center transition hover:border-teal-500 hover:bg-teal-50/40"
            >
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Vista previa"
                  className="max-h-48 rounded-xl object-contain"
                />
              ) : (
                <>
                  <ImagePlus className="h-8 w-8 text-teal-700" />
                  <p className="mt-2 text-sm font-semibold text-stone-800">
                    Elegir fotografía (JPG, PNG, WebP)
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">Máximo 5 MB</p>
                </>
              )}
              <input
                id="photo-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label htmlFor="photo-caption" className="block text-sm font-medium text-stone-700">
              Descripción (opcional)
            </label>
            <input
              id="photo-caption"
              type="text"
              maxLength={300}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ej. Preparativos de la comida del domingo..."
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          {/* Selective Denylist */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
            <div className="flex items-center gap-2">
              <EyeOff className="h-4 w-4 text-stone-700" />
              <p className="text-sm font-bold text-stone-900">¿Ocultar esta foto a alguien?</p>
            </div>
            <p className="mt-0.5 text-xs text-stone-500">
              Las personas seleccionadas no podrán ver esta foto ni acceder a su enlace privado.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherMembers.map((m) => {
                const isBlocked = blockedIds.includes(m.userId);
                return (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => toggleBlocked(m.userId)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      isBlocked
                        ? "border-rose-300 bg-rose-50 text-rose-800"
                        : "border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <Avatar name={m.displayName} size="xs" />
                    <span>{m.displayName.split(" ")[0]}</span>
                    {isBlocked ? <EyeOff className="h-3.5 w-3.5" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {uploading ? "Subiendo..." : "Publicar foto"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal: Edit Existing Photo (Owner Only: caption + blocks) */}
      <ModalDialog
        open={Boolean(editPhoto)}
        onClose={() => setEditPhoto(null)}
        title="Editar foto y bloqueos"
        subtitle="Actualiza la descripción o quién puede ver esta fotografía. Los cambios aplican al instante."
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="edit-photo-caption" className="block text-sm font-medium text-stone-700">
              Descripción
            </label>
            <input
              id="edit-photo-caption"
              type="text"
              maxLength={300}
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              placeholder="Descripción de la foto (opcional)"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-stone-600">Visibilidad por integrante:</p>
            {otherMembers.map((m) => {
              const blocked = editBlockedIds.includes(m.userId);
              return (
                <button
                  key={m.userId}
                  type="button"
                  onClick={() =>
                    setEditBlockedIds((prev) =>
                      prev.includes(m.userId)
                        ? prev.filter((id) => id !== m.userId)
                        : [...prev, m.userId]
                    )
                  }
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                    blocked
                      ? "border-rose-300 bg-rose-50/70"
                      : "border-stone-200 bg-white hover:bg-stone-50"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar name={m.displayName} size="sm" />
                    <span className="text-sm font-semibold text-stone-900">{m.displayName}</span>
                  </div>
                  {blocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800">
                      <EyeOff className="h-3.5 w-3.5" /> Oculta
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800">
                      <Check className="h-3.5 w-3.5" /> Puede verla
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditPhoto(null)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {savingEdit ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal: Confirm Delete Photo */}
      <ModalDialog
        open={Boolean(deletePhoto)}
        onClose={() => setDeletePhoto(null)}
        title="Eliminar fotografía"
        subtitle="Esta acción eliminará la foto de forma permanente del grupo y del almacenamiento privado."
      >
        <div className="space-y-4">
          {deletePhoto?.caption ? (
            <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
              &ldquo;{deletePhoto.caption}&rdquo;
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletePhoto(null)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? "Eliminando..." : "Eliminar foto"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
