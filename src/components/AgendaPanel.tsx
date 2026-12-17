import React, { useMemo, useState } from "react";
import { Appointment, Professional } from "../types";
import { appointmentTypeChipClass } from "../utils/appointmentType";
import { Check, ChevronLeft, ChevronRight, Stethoscope } from "lucide-react";

type AgendaTab = "dia" | "proximos" | "anteriores";

interface AgendaPanelProps {
  appointments: Appointment[];
  professionals: Professional[];
  todayStr: string;
  onSelectAppointment: (appointment: Appointment) => void;
  onConfirm: (appointment: Appointment) => void;
  confirmingId: string;
}

const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const weekdayName = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });

const shortDate = (date: string) => date.split("-").reverse().slice(0, 2).join("/");

const dayTitle = (date: string, todayStr: string) => {
  if (date === todayStr) return `Hoje, ${weekdayName(date)} ${shortDate(date)}`;
  if (date === addDays(todayStr, 1)) return `Amanha, ${weekdayName(date)} ${shortDate(date)}`;
  if (date === addDays(todayStr, -1)) return `Ontem, ${weekdayName(date)} ${shortDate(date)}`;
  return `${weekdayName(date)} ${shortDate(date)}`;
};

const statusChipClass = (status: Appointment["status"]) => {
  if (status === "Confirmado") return "bg-[#DDE6DD] text-[#3E523E]";
  if (status === "Agendado") return "bg-[#F5EEDD] text-[#63532C]";
  if (status === "Atendido") return "bg-[#E6EEF4] text-[#2C4A63]";
  if (status === "Faltou") return "bg-[#FBEBEB] text-[#802B2B]";
  if (status === "Cancelado") return "bg-[#EEEEEE] text-[#888888]";
  return "bg-[#EEEEEE] text-[#666666]";
};

const isConfirmed = (appointment: Appointment) =>
  appointment.status === "Confirmado" || appointment.confirmationStatus === "confirmed";

const summarize = (list: Appointment[]) => {
  const active = list.filter((item) => item.status !== "Cancelado");
  return {
    total: active.length,
    confirmed: active.filter((item) => isConfirmed(item) && item.status !== "Atendido").length,
    waiting: active.filter((item) => !isConfirmed(item) && item.status === "Agendado").length,
    attended: active.filter((item) => item.status === "Atendido").length,
    missed: active.filter((item) => item.status === "Faltou").length,
    cancelled: list.length - active.length
  };
};

const groupByDay = (list: Appointment[], descending: boolean) => {
  const map = new Map<string, Appointment[]>();
  for (const item of list) map.set(item.date, [...(map.get(item.date) || []), item]);
  const days = [...map.keys()].sort();
  if (descending) days.reverse();
  return days.map((date) => ({
    date,
    items: (map.get(date) || []).sort((a, b) => (a.time || "").localeCompare(b.time || ""))
  }));
};

export const AgendaPanel: React.FC<AgendaPanelProps> = ({
  appointments,
  professionals,
  todayStr,
  onSelectAppointment,
  onConfirm,
  confirmingId
}) => {
  const [tab, setTab] = useState<AgendaTab>("dia");
  const [selectedDay, setSelectedDay] = useState(todayStr);
  const [showCancelled, setShowCancelled] = useState(false);
  const [pastDays, setPastDays] = useState(14);

  const visible = (list: Appointment[]) => (showCancelled ? list : list.filter((item) => item.status !== "Cancelado"));

  const dayItems = useMemo(
    () => appointments.filter((item) => item.date === selectedDay).sort((a, b) => (a.time || "").localeCompare(b.time || "")),
    [appointments, selectedDay]
  );
  const upcomingEnd = addDays(todayStr, 14);
  const upcomingGroups = useMemo(
    () => groupByDay(visible(appointments.filter((item) => item.date > todayStr && item.date <= upcomingEnd)), false),
    [appointments, todayStr, upcomingEnd, showCancelled]
  );
  const pastStart = addDays(todayStr, -pastDays);
  const pastGroups = useMemo(
    () => groupByDay(visible(appointments.filter((item) => item.date < todayStr && item.date >= pastStart)), true),
    [appointments, todayStr, pastStart, showCancelled]
  );

  const renderRow = (appointment: Appointment) => {
    const professional = professionals.find((item) => item.id === appointment.professionalId);
    const color = professional?.color || "#2b2410";
    const cancelled = appointment.status === "Cancelado";
    const future = appointment.date >= todayStr;
    const confirmed = isConfirmed(appointment);

    return (
      <div
        key={appointment.id}
        onClick={() => onSelectAppointment(appointment)}
        className={`flex gap-3 p-3 rounded-2xl border border-[#f6f0e4] bg-[#fffdf8] hover:border-[#e3d6b8] hover:shadow-sm cursor-pointer transition-all ${cancelled ? "opacity-55" : ""}`}
      >
        <div className="w-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <div className="flex-1 min-w-0 flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-3">
          <div className="flex items-start justify-between gap-2 sm:block sm:w-24 sm:shrink-0">
            <div>
              <p className="text-lg font-bold text-[#2b2410] leading-none">{appointment.time}</p>
              <p className="text-[10px] text-[#8a7e64] mt-1">ate {appointment.endTime} - {appointment.duration} min</p>
            </div>
            <span className={`sm:hidden shrink-0 px-2.5 py-1 text-[10px] font-bold uppercase rounded-full tracking-wider ${statusChipClass(appointment.status)}`}>
              {appointment.status}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className={`font-bold text-sm text-[#241f14] break-words sm:truncate ${cancelled ? "line-through" : ""}`}>{appointment.patientName}</p>
            <p className="text-[11px] text-[#8a7e64] truncate">{appointment.patientPhone}</p>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <span className="text-[9px] px-2 py-0.5 rounded-md font-bold text-white uppercase whitespace-nowrap" style={{ backgroundColor: color }}>
                {professional ? professional.name : "Profissional"}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider whitespace-nowrap ${appointmentTypeChipClass(appointment.type)}`}>
                {appointment.type}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider whitespace-nowrap bg-[#F8F0DE] text-[#8A5A44]">
                {appointment.insurance || "Pagamento a definir"}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-[#f6f0e4] sm:border-0 sm:pt-0 sm:flex-col sm:items-end sm:justify-between sm:shrink-0 sm:flex-nowrap">
            <span className={`hidden sm:inline-flex px-2.5 py-1 text-[10px] font-bold uppercase rounded-full tracking-wider ${statusChipClass(appointment.status)}`}>
              {appointment.status}
            </span>
            {future && !cancelled && (
              confirmed ? (
                <span className="text-[10px] font-bold text-green-700">Presenca confirmada</span>
              ) : appointment.confirmationStatus === "declined" ? (
                <span className="text-[10px] font-bold text-red-700">Pediu reagendar</span>
              ) : (
                <span className="text-[10px] font-bold text-amber-700">Aguardando confirmacao</span>
              )
            )}
            {appointment.status === "Agendado" && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onConfirm(appointment);
                }}
                disabled={confirmingId === appointment.id}
                title="Marcar como confirmado"
                className="px-3 py-1.5 bg-green-50 border border-green-200 text-green-800 rounded-full text-[10px] font-bold inline-flex items-center gap-1 hover:bg-green-100 disabled:opacity-50"
              >
                <Check className="w-3 h-3" />
                {confirmingId === appointment.id ? "..." : "Confirmar"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderSummary = (list: Appointment[]) => {
    const totals = summarize(list);
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
        <span className="px-2 py-0.5 rounded-full bg-[#f6f0e4] text-[#2b2410]">{totals.total} horário(s)</span>
        {totals.confirmed > 0 && <span className="px-2 py-0.5 rounded-full bg-[#DDE6DD] text-[#3E523E]">{totals.confirmed} confirmada(s)</span>}
        {totals.waiting > 0 && <span className="px-2 py-0.5 rounded-full bg-[#F5EEDD] text-[#63532C]">{totals.waiting} aguardando</span>}
        {totals.attended > 0 && <span className="px-2 py-0.5 rounded-full bg-[#E6EEF4] text-[#2C4A63]">{totals.attended} atendida(s)</span>}
        {totals.missed > 0 && <span className="px-2 py-0.5 rounded-full bg-[#FBEBEB] text-[#802B2B]">{totals.missed} faltou</span>}
        {totals.cancelled > 0 && <span className="px-2 py-0.5 rounded-full bg-[#EEEEEE] text-[#888888]">{totals.cancelled} cancelada(s)</span>}
      </div>
    );
  };

  const renderGroups = (groups: { date: string; items: Appointment[] }[], emptyText: string) =>
    groups.length === 0 ? (
      <div className="text-center py-10 text-[#a89a78] italic text-sm">{emptyText}</div>
    ) : (
      <div className="space-y-5">
        {groups.map((group) => (
          <section key={group.date} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-[#2b2410] capitalize">{dayTitle(group.date, todayStr)}</h4>
              {renderSummary(group.items)}
            </div>
            <div className="space-y-2">{group.items.map(renderRow)}</div>
          </section>
        ))}
      </div>
    );

  const tabs: { id: AgendaTab; label: string }[] = [
    { id: "dia", label: "Dia" },
    { id: "proximos", label: "Proximos dias" },
    { id: "anteriores", label: "Dias anteriores" }
  ];

  return (
    <div className="bg-white rounded-[32px] shadow-sm border border-[#efe7d6] overflow-hidden">
      <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#faf7f0] bg-[#fffdf8] space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-xl text-[#241f14] flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-[#2b2410]" />
            Agenda
          </h3>
          <label className="inline-flex items-center gap-2 text-[11px] font-bold text-[#8a7e64] cursor-pointer">
            <input type="checkbox" checked={showCancelled} onChange={(event) => setShowCancelled(event.target.checked)} />
            Mostrar cancelados
          </label>
        </div>
        <div className="flex w-full sm:inline-flex sm:w-auto rounded-2xl bg-[#f6f0e4] p-1 gap-1">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 sm:flex-none px-2 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${tab === item.id ? "bg-white text-[#2b2410] shadow-sm" : "text-[#8a7e64] hover:text-[#2b2410]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 sm:p-5 space-y-4 sm:max-h-[640px] sm:overflow-y-auto">
        {tab === "dia" && (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setSelectedDay(addDays(selectedDay, -1))} className="p-2 rounded-xl border border-[#e3d6b8] text-[#2b2410] hover:bg-[#faf7f0]" aria-label="Dia anterior">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-center flex-1 min-w-0 sm:flex-none sm:min-w-[190px]">
                  <p className="text-sm font-bold text-[#241f14] capitalize">{dayTitle(selectedDay, todayStr)}</p>
                </div>
                <button type="button" onClick={() => setSelectedDay(addDays(selectedDay, 1))} className="p-2 rounded-xl border border-[#e3d6b8] text-[#2b2410] hover:bg-[#faf7f0]" aria-label="Proximo dia">
                  <ChevronRight className="w-4 h-4" />
                </button>
                {selectedDay !== todayStr && (
                  <button type="button" onClick={() => setSelectedDay(todayStr)} className="px-3 py-2 rounded-xl bg-[#2b2410] text-white text-xs font-bold hover:bg-[#1a160b]">
                    Hoje
                  </button>
                )}
                <input
                  type="date"
                  value={selectedDay}
                  onChange={(event) => event.target.value && setSelectedDay(event.target.value)}
                  className="basis-full sm:basis-auto px-3 py-2 rounded-xl border border-[#e3d6b8] text-xs text-[#2b2410] bg-white"
                />
              </div>
              {renderSummary(dayItems)}
            </div>
            {visible(dayItems).length === 0 ? (
              <div className="text-center py-10 text-[#a89a78] italic text-sm">Nenhum atendimento neste dia.</div>
            ) : (
              <div className="space-y-2">{visible(dayItems).map(renderRow)}</div>
            )}
          </>
        )}

        {tab === "proximos" && (
          <>
            <p className="text-xs text-[#8a7e64]">Proximos 14 dias, ate {shortDate(upcomingEnd)}.</p>
            {renderGroups(upcomingGroups, "Nenhum agendamento nos proximos 14 dias.")}
          </>
        )}

        {tab === "anteriores" && (
          <>
            <p className="text-xs text-[#8a7e64]">Ultimos {pastDays} dias, do mais recente para o mais antigo.</p>
            {renderGroups(pastGroups, `Nenhum atendimento nos ultimos ${pastDays} dias.`)}
            <div className="text-center">
              <button type="button" onClick={() => setPastDays(pastDays + 30)} className="px-4 py-2 rounded-xl border border-[#e3d6b8] text-xs font-bold text-[#2b2410] hover:bg-[#faf7f0]">
                Ver mais 30 dias
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
