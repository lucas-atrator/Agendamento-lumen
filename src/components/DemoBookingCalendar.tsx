import React, { useEffect, useMemo, useState } from "react";
import { BellRing, CalendarCheck2, ChevronLeft, ChevronRight, Clock, LoaderCircle, RefreshCw } from "lucide-react";
import { Appointment, ClinicSettings, ClinicalReminder, Patient, Professional } from "../types";
import { SalonService } from "../data/mockData";
import { ReminderPicker } from "./ReminderPicker";
import { emptyReminderDraft, formatLongDate, reminderDueDate, suggestedReturn, todayISO } from "../utils/reminders";

export type NewReminderInput = Omit<ClinicalReminder, "id" | "status" | "createdBy" | "createdAt" | "updatedAt" | "completedAt">;

// Calendario de demonstracao: substitui o Cal.com enquanto o salao nao tem conta conectada.
// Mostra os horarios livres reais da agenda e cria o agendamento direto no sistema.

interface DemoBookingCalendarProps {
  professional: Professional;
  service?: SalonService;
  patient?: Patient;
  appointments: Appointment[];
  settings: ClinicSettings;
  onCreateAppointment: (draft: Omit<Appointment, "id">) => Promise<Appointment>;
  onViewAppointment: (appointment: Appointment) => void;
  onCreatePatient?: (name: string, phone: string) => Promise<Patient>;
  onCreateReminder?: (reminder: NewReminderInput) => Promise<unknown>;
}

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEKDAYS_LONG = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const parseISO = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };

export const DemoBookingCalendar: React.FC<DemoBookingCalendarProps> = ({
  professional, service, patient, appointments, settings, onCreateAppointment, onViewAppointment, onCreatePatient, onCreateReminder
}) => {
  const workingDays = professional.workingDays?.length ? professional.workingDays : (settings.workingDays || [2, 3, 4, 5, 6]);
  const [weekOffset, setWeekOffset] = useState(0);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Appointment | null>(null);
  const [reminder, setReminder] = useState(emptyReminderDraft());
  const [createdReminderDue, setCreatedReminderDue] = useState("");

  // Ao trocar o servico, sugere o prazo de retorno dele (ela pode mudar).
  useEffect(() => {
    const suggestion = suggestedReturn(service?.returnDays);
    setReminder(current => ({
      ...current,
      ...suggestion,
      note: service ? `Oferecer ${service.name.toLowerCase()} de novo` : current.note
    }));
  }, [service?.name]);

  const days = useMemo(() => {
    const list: Date[] = [];
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() + weekOffset * 7);
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      list.push(d);
    }
    return list;
  }, [weekOffset]);

  const duration = service?.minutes || professional.defaultDuration || 60;

  const slots = useMemo(() => {
    if (!day) return [];
    const date = parseISO(day);
    const open = toMin(professional.workingHoursStart || "09:00");
    // Sabado fecha as 17h, demais dias as 19h (conforme biolink).
    const close = date.getDay() === 6 ? 17 * 60 : toMin(professional.workingHoursEnd || "19:00");
    const busy = appointments.filter(a => a.professionalId === professional.id && a.date === day && a.status !== "Cancelado");
    const now = new Date();
    const isToday = toISO(now) === day;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const result: { time: string; free: boolean }[] = [];
    for (let m = open; m + Math.min(duration, 60) <= close; m += 30) {
      const end = m + duration;
      const clash = busy.some(a => toMin(a.time) < end && m < toMin(a.endTime || a.time));
      result.push({ time: toTime(m), free: !clash && !(isToday && m <= nowMin) });
    }
    return result;
  }, [day, appointments, professional, duration]);

  const confirm = async () => {
    setError("");
    if (!service) return setError("Escolha o tipo de atendimento no passo 3.");
    const clientName = patient?.name || name.trim();
    const clientPhone = patient?.phone || phone.trim();
    if (!clientName || !clientPhone) return setError("Informe nome e WhatsApp da cliente.");
    const due = reminder.enabled ? reminderDueDate(reminder, day) : "";
    if (reminder.enabled && !due) return setError("Escolha a data do lembrete.");
    setSaving(true);
    try {
      // Cliente nova vira ficha, para o historico ficar guardado.
      const linkedPatient = patient || (onCreatePatient ? await onCreatePatient(clientName, clientPhone) : undefined);
      const appointment = await onCreateAppointment({
        patientId: linkedPatient?.id || "",
        patientName: clientName,
        patientPhone: clientPhone,
        professionalId: professional.id,
        date: day,
        time,
        endTime: toTime(toMin(time) + duration),
        duration,
        type: service.name,
        status: "Agendado",
        notes: "",
        source: "internal",
        confirmationStatus: "pending"
      });
      if (due && onCreateReminder) {
        await onCreateReminder({
          title: reminder.note.trim() || `Chamar ${clientName.split(" ")[0]} de novo`,
          description: `Último serviço: ${service.name} com ${professional.name} em ${day.split("-").reverse().join("/")}.`,
          priority: "Media",
          dueDate: due,
          patientId: linkedPatient?.id,
          professionalId: professional.id
        });
      }
      setCreatedReminderDue(due);
      setCreated(appointment);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível agendar.");
    } finally {
      setSaving(false);
    }
  };

  const reset = () => { setCreated(null); setCreatedReminderDue(""); setReminder(r => ({ ...r, enabled: false })); setDay(""); setTime(""); setName(""); setPhone(""); };

  if (created) {
    const d = parseISO(created.date);
    const first = created.patientName.split(" ")[0];
    return (
      <div className="rounded-3xl border border-green-200 bg-green-50/40 p-6 grid gap-6 md:grid-cols-2 items-center">
        <div className="text-center md:text-left">
          <div className="w-14 h-14 mx-auto md:mx-0 rounded-full bg-green-100 border border-green-200 flex items-center justify-center text-green-700">
            <CalendarCheck2 className="w-7 h-7" />
          </div>
          <p className="text-[10px] uppercase font-extrabold tracking-widest text-green-700 mt-4">Horário marcado</p>
          <h2 className="font-serif text-2xl text-[#241f14] mt-1">{created.patientName}</h2>
          <p className="text-sm text-[#241f14] mt-2 capitalize">{WEEKDAYS_LONG[d.getDay()]}, {d.getDate()} de {MONTHS[d.getMonth()]} · {created.time}</p>
          <p className="text-xs text-[#8a7e64] mt-1">{created.type} com {professional.name} · {created.duration} min</p>
          {createdReminderDue && (
            <p className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 rounded-full bg-[#fffaf0] border border-[#B08C2C]/40 text-[11px] font-bold text-[#2b2410]">
              <BellRing className="w-3.5 h-3.5 text-[#B08C2C]" /> Lembrete: {formatLongDate(createdReminderDue)}
            </p>
          )}
          <div className="flex flex-wrap gap-2 mt-5 justify-center md:justify-start">
            <button type="button" onClick={() => onViewAppointment(created)} className="px-4 py-2.5 bg-[#2b2410] text-white rounded-2xl text-xs font-bold">Ver agendamento</button>
            <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-bold"><RefreshCw className="w-3.5 h-3.5" /> Marcar outro</button>
          </div>
        </div>
        <div>
          <p className="text-[10px] uppercase font-bold tracking-wider text-[#8a7e64] mb-2">A cliente recebe no WhatsApp agora:</p>
          <div className="bg-[#efeae2] rounded-2xl p-3">
            <div className="bg-white rounded-lg rounded-tl-none px-3 py-2 text-[13px] leading-snug text-[#111b21] shadow-sm whitespace-pre-line">
              {`Olá, ${first}! ✨\n\nSeu horário no Lúmen Espaço de Beleza está marcado:\n\n💇‍♀️ ${created.type} com ${professional.name}\n📅 ${WEEKDAYS_LONG[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}\n🕐 ${created.time}\n\nToleramos até 20 minutos de atraso. Para remarcar, avise com 24h de antecedência. 💛`}
              <div className="text-right text-[10px] text-[#667781] mt-1">agora</div>
            </div>
          </div>
          <p className="text-[11px] text-[#8a7e64] mt-2">Na véspera ela recebe o lembrete para confirmar. Veja todas as mensagens em "Avisos ao cliente".</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_290px]">
      <div>
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-bold text-[#241f14] capitalize">
            {MONTHS[days[0].getMonth()]} {days[0].getFullYear()}
          </p>
          <div className="flex gap-1">
            <button type="button" disabled={weekOffset === 0} onClick={() => setWeekOffset(w => w - 1)} className="p-1.5 rounded-lg border border-[#efe7d6] disabled:opacity-30 hover:bg-[#faf7f0]"><ChevronLeft className="w-4 h-4" /></button>
            <button type="button" disabled={weekOffset >= 5} onClick={() => setWeekOffset(w => w + 1)} className="p-1.5 rounded-lg border border-[#efe7d6] disabled:opacity-30 hover:bg-[#faf7f0]"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {days.map(d => {
            const iso = toISO(d);
            const open = workingDays.includes(d.getDay());
            const active = iso === day;
            return (
              <button
                key={iso}
                type="button"
                disabled={!open}
                onClick={() => { setDay(iso); setTime(""); }}
                className={`rounded-2xl py-2.5 text-center border transition-all ${active ? "bg-[#2b2410] text-white border-[#2b2410]" : open ? "bg-[#faf7f0] border-[#efe7d6] hover:border-[#B08C2C] text-[#241f14]" : "bg-transparent border-transparent text-[#c9bfa6] line-through"}`}
              >
                <span className="block text-[10px] font-bold uppercase">{WEEKDAYS_SHORT[d.getDay()]}</span>
                <span className="block text-lg font-bold leading-tight">{d.getDate()}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-5">
          {!day ? (
            <p className="text-xs text-[#8a7e64] italic text-center py-8">Escolha um dia acima. Segunda e domingo o salão fecha.</p>
          ) : (
            <>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#a89a78] mb-2">
                Horários livres · {service ? `${service.name} (${duration} min)` : "escolha o serviço"}
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {slots.map(s => (
                  <button
                    key={s.time}
                    type="button"
                    disabled={!s.free}
                    onClick={() => setTime(s.time)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all ${time === s.time ? "bg-[#B08C2C] text-white border-[#B08C2C]" : s.free ? "bg-white border-[#e3d6b8] text-[#2b2410] hover:border-[#B08C2C]" : "bg-[#f6f0e4] border-transparent text-[#c9bfa6] line-through"}`}
                  >
                    {s.time}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="bg-[#fffdf8] border border-[#efe7d6] rounded-3xl p-4 space-y-3 h-fit">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#a89a78]">Resumo</p>
        <div className="text-sm space-y-1">
          <p><span className="text-[#8a7e64]">Profissional:</span> <strong>{professional.name}</strong></p>
          <p><span className="text-[#8a7e64]">Serviço:</span> <strong>{service?.name || "—"}</strong></p>
          {service && <p className="text-xs text-[#B08C2C] font-semibold">{service.price}</p>}
          <p className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[#8a7e64]" /> <strong>{day && time ? `${day.split("-").reverse().slice(0, 2).join("/")} às ${time}` : "—"}</strong></p>
        </div>
        {patient ? (
          <p className="text-sm"><span className="text-[#8a7e64]">Cliente:</span> <strong>{patient.name}</strong></p>
        ) : (
          <div className="space-y-2">
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Nome da cliente" className="w-full bg-white border border-[#efe7d6] rounded-xl px-3 py-2 text-sm outline-none focus:border-[#2b2410]" />
            <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="WhatsApp (83) 9...." className="w-full bg-white border border-[#efe7d6] rounded-xl px-3 py-2 text-sm outline-none focus:border-[#2b2410]" />
          </div>
        )}
        <ReminderPicker
          value={reminder}
          onChange={setReminder}
          baseDate={day || todayISO()}
          compact
          suggestionLabel={service?.returnDays ? `Sugestão para ${service.name.toLowerCase()}. Ela pode mudar.` : undefined}
        />
        {error && <p className="text-xs text-red-700">{error}</p>}
        <button
          type="button"
          disabled={!day || !time || saving}
          onClick={confirm}
          className="w-full inline-flex items-center justify-center gap-2 py-3 bg-[#2b2410] text-white rounded-2xl text-xs font-bold disabled:opacity-40 hover:bg-[#1a160b]"
        >
          {saving && <LoaderCircle className="w-4 h-4 animate-spin" />}
          Confirmar agendamento
        </button>
      </div>
    </div>
  );
};
