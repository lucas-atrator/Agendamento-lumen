import React, { useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MessageCircle,
  NotebookPen,
  Phone,
  UserRound,
  X
} from "lucide-react";
import { Appointment, Professional, SystemUser } from "../types";
import { appointmentTypeChipClass } from "../utils/appointmentType";

interface AppointmentDetailsModalProps {
  appointment: Appointment | null;
  professionals: Professional[];
  currentUser: SystemUser;
  onClose: () => void;
  onCancel: (appointment: Appointment, cancellationReason: string) => Promise<Appointment>;
  onConfirmAttendance: (appointment: Appointment) => Promise<Appointment>;
  onSaveNotes: (appointment: Appointment, notes: string) => Promise<Appointment>;
}

function displayDate(date: string) {
  const [year, month, day] = date.split("-");
  return year && month && day ? `${day}/${month}/${year}` : date;
}

export const AppointmentDetailsModal: React.FC<AppointmentDetailsModalProps> = ({
  appointment,
  professionals,
  currentUser,
  onClose,
  onCancel,
  onConfirmAttendance,
  onSaveNotes
}) => {
  const [showCancellation, setShowCancellation] = useState(false);
  const [cancellationReason, setCancellationReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [showNotesEditor, setShowNotesEditor] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setShowCancellation(false);
    setCancellationReason("");
    setSubmitting(false);
    setConfirming(false);
    setShowNotesEditor(false);
    setNotesDraft(appointment?.notes || "");
    setSavingNotes(false);
    setError("");
  }, [appointment?.id, appointment?.notes]);

  useEffect(() => {
    if (!appointment) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting && !savingNotes) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [appointment, onClose, submitting, savingNotes]);

  const professional = useMemo(
    () => professionals.find((item) => item.id === appointment?.professionalId),
    [appointment?.professionalId, professionals]
  );
  const currentProfessional = useMemo(
    () => professionals.find((item) => item.email?.toLowerCase() === currentUser.email.toLowerCase()),
    [currentUser.email, professionals]
  );
  const canModifyForRole = currentUser.role !== "Profissional" || currentProfessional?.id === appointment?.professionalId;
  const canCancel = Boolean(
    appointment &&
    appointment.status !== "Cancelado" &&
    canModifyForRole
  );
  const canConfirm = Boolean(
    appointment &&
    appointment.status === "Agendado" &&
    canModifyForRole
  );

  if (!appointment) return null;

  const confirmationLabel = appointment.confirmationStatus === "confirmed"
    ? "Confirmado pelo WhatsApp"
    : appointment.confirmationStatus === "declined"
      ? "Cliente pediu reagendamento"
      : "Aguardando confirmacao";

  const handleConfirmCancellation = async () => {
    if (!appointment) return;
    const reason = cancellationReason.trim();
    if (!reason) {
      setError("Informe o motivo do cancelamento.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await onCancel(appointment, reason);
      setShowCancellation(false);
      setCancellationReason("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Nao foi possivel cancelar o agendamento.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAttendance = async () => {
    if (!appointment) return;
    setConfirming(true);
    setError("");
    try {
      await onConfirmAttendance(appointment);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Nao foi possivel confirmar o atendimento.");
    } finally {
      setConfirming(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!appointment) return;
    setSavingNotes(true);
    setError("");
    try {
      await onSaveNotes(appointment, notesDraft.trim());
      setShowNotesEditor(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Nao foi possivel salvar a anotacao.");
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/45 p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="appointment-details-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting && !savingNotes) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white border border-[#efe7d6] rounded-2xl shadow-2xl">
        <div className="px-6 py-5 border-b border-[#efe7d6] flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase font-bold text-[#B08C2C]">Detalhes do atendimento</p>
            <h2 id="appointment-details-title" className="font-serif text-2xl text-[#2b2410] mt-1">
              {appointment.patientName}
            </h2>
            <div className="flex items-center gap-2 mt-2">
              <span className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-full tracking-wider ${appointmentTypeChipClass(appointment.type)}`}>
                {appointment.type}
              </span>
              <span className="px-2.5 py-1 text-[10px] font-bold uppercase rounded-full tracking-wider bg-[#EEEEEE] text-[#666666]">
                {appointment.status}
              </span>
              <span className="px-2.5 py-1 text-[10px] font-bold uppercase rounded-full tracking-wider bg-[#F8F0DE] text-[#8A5A44]">
                Pagamento: {appointment.insurance || "Nao informado"}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting || savingNotes}
            className="w-9 h-9 inline-flex items-center justify-center border border-[#efe7d6] rounded-lg text-[#8a7e64] hover:bg-[#faf7f0] disabled:opacity-50"
            title="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
            <div className="flex gap-3">
              <CalendarDays className="w-4 h-4 text-[#B08C2C] shrink-0" />
              <div><p className="text-[#8a7e64]">Data</p><p className="font-bold mt-0.5">{displayDate(appointment.date)}</p></div>
            </div>
            <div className="flex gap-3">
              <Clock3 className="w-4 h-4 text-[#B08C2C] shrink-0" />
              <div><p className="text-[#8a7e64]">Horario</p><p className="font-bold mt-0.5">{appointment.time} - {appointment.endTime}</p></div>
            </div>
            <div className="flex gap-3">
              <UserRound className="w-4 h-4 text-[#B08C2C] shrink-0" />
              <div><p className="text-[#8a7e64]">Profissional</p><p className="font-bold mt-0.5">{professional?.name || "Nao identificada"}</p></div>
            </div>
            <div className="flex gap-3">
              <Phone className="w-4 h-4 text-[#B08C2C] shrink-0" />
              <div><p className="text-[#8a7e64]">Telefone</p><p className="font-bold mt-0.5">{appointment.patientPhone || "Nao informado"}</p></div>
            </div>
            <div className="flex gap-3">
              <CheckCircle2 className="w-4 h-4 text-[#B08C2C] shrink-0" />
              <div><p className="text-[#8a7e64]">Status</p><p className="font-bold mt-0.5">{appointment.status}</p></div>
            </div>
            <div className="flex gap-3">
              <MessageCircle className="w-4 h-4 text-[#B08C2C] shrink-0" />
              <div><p className="text-[#8a7e64]">WhatsApp</p><p className="font-bold mt-0.5">{confirmationLabel}</p></div>
            </div>
          </div>

          <div className="border-t border-[#efe7d6] pt-4 text-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[#8a7e64] font-bold uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                <NotebookPen className="w-3.5 h-3.5 text-[#B08C2C]" />
                Anotações do atendimento
              </p>
              <button
                type="button"
                onClick={() => {
                  setNotesDraft(appointment.notes || "");
                  setShowNotesEditor((current) => !current);
                }}
                disabled={savingNotes}
                className="px-3 py-1.5 border border-[#e3d6b8] text-[#2b2410] rounded-lg text-[10px] font-bold hover:bg-[#faf7f0] disabled:opacity-50"
              >
                {appointment.notes ? "Editar" : "Anotar"}
              </button>
            </div>

            {showNotesEditor ? (
              <div className="space-y-2">
                <textarea
                  value={notesDraft}
                  onChange={(event) => setNotesDraft(event.target.value)}
                  rows={3}
                  disabled={savingNotes}
                  placeholder="Ex.: cliente quer manter o comprimento, usar tom 7.1..."
                  className="w-full bg-[#faf7f0] border border-[#e3d6b8] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2b2410] disabled:opacity-60"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setShowNotesEditor(false); setNotesDraft(appointment.notes || ""); }}
                    disabled={savingNotes}
                    className="px-4 py-2 border border-[#e3d6b8] text-[#2b2410] rounded-lg text-[10px] font-bold disabled:opacity-50"
                  >
                    Descartar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveNotes()}
                    disabled={savingNotes}
                    className="px-4 py-2 bg-[#2b2410] text-white rounded-lg text-[10px] font-bold disabled:opacity-50"
                  >
                    {savingNotes ? "Salvando..." : "Salvar anotacao"}
                  </button>
                </div>
              </div>
            ) : (
              <p className={`leading-relaxed ${appointment.notes ? "text-[#241f14]" : "text-[#a89a78] italic"}`}>
                {appointment.notes || "Nenhuma anotacao registrada para este atendimento."}
              </p>
            )}
          </div>

          {appointment.status === "Cancelado" && (
            <div className="border border-red-200 bg-red-50 px-4 py-3 rounded-lg text-xs text-red-800">
              <p className="font-bold">Agendamento cancelado</p>
              <p className="mt-1">{appointment.cancellationReason || "Motivo nao informado."}</p>
            </div>
          )}

          {!canModifyForRole && appointment.status !== "Cancelado" && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-4 py-3 rounded-lg">
              Esta conta pode modificar somente atendimentos da propria agenda.
            </p>
          )}

          {showCancellation && canCancel && (
            <div className="border-t border-[#efe7d6] pt-5 space-y-3">
              <label htmlFor="cancellation-reason" className="text-xs font-bold text-[#241f14]">
                Motivo do cancelamento
              </label>
              <textarea
                id="cancellation-reason"
                value={cancellationReason}
                onChange={(event) => setCancellationReason(event.target.value)}
                rows={3}
                disabled={submitting}
                placeholder="Ex.: cliente solicitou reagendamento"
                className="w-full bg-[#faf7f0] border border-[#e3d6b8] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2b2410] disabled:opacity-60"
              />
              {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setShowCancellation(false); setError(""); }}
                  disabled={submitting}
                  className="px-4 py-2.5 border border-[#e3d6b8] text-[#2b2410] rounded-lg text-xs font-bold disabled:opacity-50"
                >
                  Manter agendamento
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmCancellation()}
                  disabled={submitting}
                  className="px-4 py-2.5 bg-red-700 text-white rounded-lg text-xs font-bold disabled:opacity-50"
                >
                  {submitting ? "Cancelando..." : "Confirmar cancelamento"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#efe7d6] flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting || savingNotes}
            className="px-4 py-2.5 border border-[#e3d6b8] text-[#2b2410] rounded-lg text-xs font-bold disabled:opacity-50"
          >
            Fechar
          </button>
          <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
            {canConfirm && !showCancellation && (
              <button
                type="button"
                onClick={() => void handleConfirmAttendance()}
                disabled={confirming}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-green-50 border border-green-200 text-green-800 rounded-lg text-xs font-bold disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {confirming ? "Confirmando..." : "Confirmar atendimento"}
              </button>
            )}
            {canCancel && !showCancellation && (
              <button
                type="button"
                onClick={() => setShowCancellation(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg text-xs font-bold"
              >
                <Ban className="w-4 h-4" />
                Cancelar agendamento
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
