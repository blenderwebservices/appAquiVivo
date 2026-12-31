"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import {
  Send,
  PhoneCall,
  Handshake,
  Users,
  MessageCircle,
  Plus,
} from "lucide-react";
import type { ConversationDTO, DirectoryMemberDTO, MessageDTO } from "@shared/types";
import { Avatar } from "@/components/Avatar";
import { ModalDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";

export default function MessagesPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = use(params);
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string>("");
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [members, setMembers] = useState<DirectoryMemberDTO[]>([]);
  const [myUserId, setMyUserId] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Modals
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [callNotes, setCallNotes] = useState("");

  const [proposeOpen, setProposeOpen] = useState(false);
  const [sourceMsg, setSourceMsg] = useState<MessageDTO | null>(null);
  const [agreementTitle, setAgreementTitle] = useState("");
  const [agreementSummary, setAgreementSummary] = useState("");
  const [proposing, setProposing] = useState(false);

  const loadConversations = useCallback(async () => {
    const [convRes, dirRes, meRes] = await Promise.all([
      fetch(`/api/v1/groups/${groupId}/conversations`, { cache: "no-store" }),
      fetch(`/api/v1/groups/${groupId}/directory`, { cache: "no-store" }),
      fetch("/api/v1/auth/me", { cache: "no-store" }),
    ]);
    if (meRes.ok) {
      const meData = await meRes.json();
      setMyUserId(meData.user?.id || "");
    }
    if (dirRes.ok) {
      const dirData = (await dirRes.json()) as { members: DirectoryMemberDTO[] };
      setMembers(dirData.members);
    }
    if (convRes.ok) {
      const data = (await convRes.json()) as { conversations: ConversationDTO[] };
      setConversations(data.conversations);
      setSelectedConvId((prev) =>
        prev && data.conversations.some((c) => c.id === prev)
          ? prev
          : data.conversations[0]?.id || ""
      );
    }
  }, [groupId]);

  const loadMessages = useCallback(async (convId: string) => {
    if (!convId) return;
    const res = await fetch(`/api/v1/conversations/${convId}/messages`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { messages: MessageDTO[] };
      setMessages(data.messages);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (selectedConvId) {
      void loadMessages(selectedConvId);
    }
  }, [selectedConvId, loadMessages]);

  useEffect(() => {
    const es = new EventSource(`/api/v1/groups/${groupId}/events`);
    es.addEventListener("update", (evt) => {
      const parsed = JSON.parse((evt as MessageEvent).data) as { type: string };
      if (parsed.type === "message") {
        void loadConversations();
        if (selectedConvId) void loadMessages(selectedConvId);
      }
    });
    return () => es.close();
  }, [groupId, selectedConvId, loadConversations, loadMessages]);

  const selectedConv = conversations.find((c) => c.id === selectedConvId) ?? null;

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !draft.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/v1/conversations/${selectedConvId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "text", content: draft.trim() }),
      });
      if (res.ok) {
        setDraft("");
        await loadMessages(selectedConvId);
        await loadConversations();
      }
    } finally {
      setSending(false);
    }
  };

  const handleLogCallSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !callNotes.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/v1/conversations/${selectedConvId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "call_summary", content: callNotes.trim() }),
      });
      if (res.ok) {
        setCallNotes("");
        setCallModalOpen(false);
        showToast("Resumen de llamada registrado en la conversación.");
        await loadMessages(selectedConvId);
        await loadConversations();
      }
    } finally {
      setSending(false);
    }
  };

  const handleStartDirectChat = async (targetUserId: string) => {
    const res = await fetch(`/api/v1/groups/${groupId}/conversations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "direct", participantUserId: targetUserId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { conversationId: string };
      setNewChatOpen(false);
      await loadConversations();
      setSelectedConvId(data.conversationId);
    }
  };

  const openProposeModal = (msg: MessageDTO) => {
    setSourceMsg(msg);
    setAgreementTitle(
      msg.kind === "call_summary" ? "Acuerdo derivado de llamada" : "Acuerdo consensuado"
    );
    setAgreementSummary(msg.content);
    setProposeOpen(true);
  };

  const handleProposeAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !agreementTitle.trim() || !agreementSummary.trim()) return;
    setProposing(true);
    try {
      const res = await fetch(`/api/v1/groups/${groupId}/agreements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceConversationId: selectedConvId,
          sourceMessageId: sourceMsg?.id ?? null,
          title: agreementTitle.trim(),
          summary: agreementSummary.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo proponer el acuerdo.", "error");
        return;
      }
      setProposeOpen(false);
      showToast("Propuesta enviada. Se publicará en el Muro cuando todos aprueben.");
    } finally {
      setProposing(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Mensajes y Llamadas</h1>
          <p className="mt-0.5 text-sm text-stone-600">
            Conversa en grupo o 1:1, registra resúmenes de llamadas y propón acuerdos al Muro Común.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewChatOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" /> Nuevo chat 1:1
        </button>
      </div>

      <div className="grid min-h-[34rem] min-w-0 overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xs md:grid-cols-12">
        {/* Conversations list */}
        <aside className="min-w-0 border-b border-stone-200 bg-stone-50/70 md:col-span-4 md:border-r md:border-b-0">
          <div className="border-b border-stone-200/80 px-4 py-3 text-xs font-semibold tracking-wide text-stone-500 uppercase">
            Conversaciones ({conversations.length})
          </div>
          <div className="max-h-56 divide-y divide-stone-100 overflow-y-auto md:max-h-none">
            {conversations.map((conv) => {
              const active = conv.id === selectedConvId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedConvId(conv.id)}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition ${
                    active ? "bg-teal-50/80" : "hover:bg-stone-100/70"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      conv.type === "group"
                        ? "bg-teal-700 text-white"
                        : "bg-stone-200 text-stone-700"
                    }`}
                  >
                    {conv.type === "group" ? (
                      <Users className="h-4 w-4" />
                    ) : (
                      <MessageCircle className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-stone-900">{conv.title}</p>
                      <span className="shrink-0 rounded bg-stone-200/70 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                        {conv.type === "group" ? "Grupal" : "1:1"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-stone-500">
                      {conv.lastMessage
                        ? `${conv.lastMessage.senderName.split(" ")[0]}: ${conv.lastMessage.content}`
                        : "Sin mensajes todavía"}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active thread */}
        <section className="flex min-w-0 flex-col md:col-span-8">
          {selectedConv ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-stone-200 px-4 py-3.5 sm:px-5">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-bold text-stone-900">{selectedConv.title}</h2>
                  <p className="truncate text-xs text-stone-500">
                    Participantes:{" "}
                    {selectedConv.participants.map((p) => p.displayName.split(" ")[0]).join(", ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCallModalOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                >
                  <PhoneCall className="h-3.5 w-3.5" /> Registrar llamada
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAF8F5]/60 p-3.5 sm:p-5">
                {messages.length === 0 ? (
                  <p className="py-10 text-center text-sm text-stone-500">
                    Inicia la conversación o registra el resumen de una llamada.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === myUserId;
                    const isCall = msg.kind === "call_summary";
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isCall ? "items-stretch" : isMine ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[92%] break-words rounded-2xl p-3.5 shadow-xs sm:max-w-xl ${
                            isCall
                              ? "border border-amber-200 bg-amber-50/90 text-amber-950"
                              : isMine
                                ? "bg-teal-700 text-white"
                                : "border border-stone-200 bg-white text-stone-900"
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-3">
                            <span
                              className={`flex items-center gap-1.5 text-xs font-semibold ${
                                isCall
                                  ? "text-amber-900"
                                  : isMine
                                    ? "text-teal-100"
                                    : "text-stone-700"
                              }`}
                            >
                              {isCall ? <PhoneCall className="h-3.5 w-3.5" /> : null}
                              {isCall ? `Resumen de llamada · ${msg.senderName}` : msg.senderName}
                            </span>
                            <span
                              className={`text-[10px] ${
                                isCall
                                  ? "text-amber-700"
                                  : isMine
                                    ? "text-teal-200"
                                    : "text-stone-400"
                              }`}
                            >
                              {new Date(msg.createdAt).toLocaleTimeString("es-MX", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed">
                            {msg.content}
                          </p>
                          <div className="mt-2.5 flex justify-end">
                            <button
                              type="button"
                              onClick={() => openProposeModal(msg)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                isCall
                                  ? "bg-amber-200/80 text-amber-950 hover:bg-amber-200"
                                  : isMine
                                    ? "bg-teal-800/80 text-teal-50 hover:bg-teal-900"
                                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                              }`}
                            >
                              <Handshake className="h-3 w-3" /> Proponer como Acuerdo al Muro
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendText}
                className="flex min-w-0 items-center gap-2 border-t border-stone-200 bg-white p-3 sm:p-3.5"
              >
                <input
                  type="text"
                  aria-label="Escribir mensaje"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Escribe un mensaje..."
                  className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 sm:px-3.5"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 sm:px-4"
                >
                  <Send className="h-4 w-4" /> Enviar
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-10 text-sm text-stone-500">
              Selecciona una conversación para comenzar.
            </div>
          )}
        </section>
      </div>

      {/* Modal: New 1:1 Chat */}
      <ModalDialog
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="Iniciar conversación 1:1"
        subtitle="Elige con qué integrante del grupo deseas abrir un hilo privado."
      >
        <div className="space-y-2">
          {members
            .filter((m) => !m.isSelf)
            .map((m) => (
              <button
                key={m.userId}
                type="button"
                onClick={() => void handleStartDirectChat(m.userId)}
                className="flex w-full items-center gap-3 rounded-xl border border-stone-200 p-3 text-left hover:border-teal-400 hover:bg-teal-50/50"
              >
                <Avatar name={m.displayName} size="sm" />
                <span className="text-sm font-semibold text-stone-900">{m.displayName}</span>
              </button>
            ))}
        </div>
      </ModalDialog>

      {/* Modal: Call Summary */}
      <ModalDialog
        open={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        title="Registrar resumen de llamada"
        subtitle="Se guardará como tarjeta diferenciada en este chat y podrá proponerse como acuerdo."
      >
        <form onSubmit={handleLogCallSummary} className="space-y-4">
          <div>
            <label htmlFor="call-summary-notes" className="block text-sm font-medium text-stone-700">
              Fecha, duración y puntos tratados
            </label>
            <textarea
              id="call-summary-notes"
              required
              rows={4}
              value={callNotes}
              onChange={(e) => setCallNotes(e.target.value)}
              placeholder="Ej. Llamada de 10 min con Carlos: acordamos turnarnos para acompañar a mamá el próximo martes..."
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCallModalOpen(false)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={sending}
              className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              Guardar resumen
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal: Propose Agreement */}
      <ModalDialog
        open={proposeOpen}
        onClose={() => setProposeOpen(false)}
        title="Proponer Acuerdo al Muro Común"
        subtitle="Este acuerdo permanecerá privado hasta que el 100% de los participantes de esta conversación lo apruebe."
      >
        <form onSubmit={handleProposeAgreement} className="space-y-4">
          <div>
            <label htmlFor="agr-title" className="block text-sm font-medium text-stone-700">
              Título del acuerdo
            </label>
            <input
              id="agr-title"
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={agreementTitle}
              onChange={(e) => setAgreementTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div>
            <label htmlFor="agr-summary" className="block text-sm font-medium text-stone-700">
              Resumen claro del compromiso
            </label>
            <textarea
              id="agr-summary"
              required
              rows={4}
              minLength={5}
              maxLength={1000}
              value={agreementSummary}
              onChange={(e) => setAgreementSummary(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          {selectedConv ? (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5">
              <p className="text-xs font-semibold text-teal-900">
                Participantes que deben aprobar antes de publicarse:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {selectedConv.participants.map((p) => (
                  <span
                    key={p.userId}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-stone-700 ring-1 ring-teal-200"
                  >
                    <Avatar name={p.displayName} size="xs" />
                    {p.displayName}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProposeOpen(false)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={proposing}
              className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {proposing ? "Enviando..." : "Solicitar consenso"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
