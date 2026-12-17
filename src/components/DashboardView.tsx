import React, { useState, useMemo } from "react";
import { Appointment, Patient, Professional, SystemUser, ClinicSettings, ClinicalReminder } from "../types";
import {
  Calendar,
  Clock,
  CheckCircle,
  Plus,
  ArrowRight,
  UserPlus,
  HeartHandshake,
  Filter,
  Stethoscope,
  Check,
  MessageCircle,
  BellRing
} from "lucide-react";
import { addInterval, dueBadge, whatsappLink, ReminderUnit } from "../utils/reminders";
import { appointmentTypeChipClass } from "../utils/appointmentType";
import { AgendaPanel } from "./AgendaPanel";

interface DashboardViewProps {
  currentUser: SystemUser;
  appointments: Appointment[];
  patients: Patient[];
  professionals: Professional[];
  settings: ClinicSettings;
  clinicalReminders: ClinicalReminder[];
  onNavigate: (viewId: string) => void;
  onOpenNewAppointment: () => void;
  onOpenNewPatient: () => void;
  onSelectAppointment: (app: Appointment) => void;
  onConfirmAttendance: (app: Appointment) => Promise<Appointment>;
  onCreateClinicalReminder: (reminder: Omit<ClinicalReminder, "id" | "status" | "createdBy" | "createdAt" | "updatedAt" | "completedAt">) => Promise<void>;
  onUpdateClinicalReminder: (reminder: ClinicalReminder) => Promise<void>;
}

const displayDateBR = (date: string) => date.split("-").reverse().join("/");

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  appointments,
  patients,
  professionals,
  settings,
  clinicalReminders,
  onNavigate,
  onOpenNewAppointment,
  onOpenNewPatient,
  onSelectAppointment,
  onConfirmAttendance,
  onCreateClinicalReminder,
  onUpdateClinicalReminder
}) => {
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: settings.timezone || "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const [selectedProfId, setSelectedProfId] = useState<string>("todas");
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [showAllReminders, setShowAllReminders] = useState(false);
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderDescription, setReminderDescription] = useState("");
  const [reminderPriority, setReminderPriority] = useState<ClinicalReminder["priority"]>("Media");
  const [reminderDueDate, setReminderDueDate] = useState("");
  const [reminderDueTime, setReminderDueTime] = useState("");
  const [reminderPatientId, setReminderPatientId] = useState("");
  const [reminderProfessionalId, setReminderProfessionalId] = useState("");
  const [confirmingId, setConfirmingId] = useState("");

  const defaultProfId = useMemo(() => {
    if (currentUser.role === "Profissional") {
      const match = professionals.find(p => p.email === currentUser.email);
      return match ? match.id : "todas";
    }
    return "todas";
  }, [currentUser, professionals]);

  const activeFilterId = currentUser.role === "Profissional" ? defaultProfId : selectedProfId;
  const activeProfessionalOptions = useMemo(() => professionals.filter(prof => prof.active), [professionals]);

  const appointmentDateTime = (appointment: Appointment) => {
    if (appointment.startAt) return new Date(appointment.startAt);
    return new Date(`${appointment.date}T${appointment.time || "00:00"}:00`);
  };

  const isActiveFilterMatch = (appointment: Appointment) => {
    return activeFilterId === "todas" || appointment.professionalId === activeFilterId;
  };

  const todayApps = useMemo(() => {
    return appointments.filter(app => {
      if (app.date !== todayStr) return false;
      return isActiveFilterMatch(app);
    });
  }, [appointments, activeFilterId, todayStr]);

  const activeTodayApps = useMemo(() => {
    return todayApps.filter(app => app.status !== "Cancelado");
  }, [todayApps]);

  const sortedUpcoming = useMemo(() => {
    return appointments
      .filter(app => isActiveFilterMatch(app))
      .filter(app => app.status !== "Cancelado" && app.date >= todayStr)
      .sort((a, b) => appointmentDateTime(a).getTime() - appointmentDateTime(b).getTime());
  }, [appointments, activeFilterId, todayStr]);

  const todayList = useMemo(() => sortedUpcoming.filter(app => app.date === todayStr), [sortedUpcoming, todayStr]);
  const futureList = useMemo(() => sortedUpcoming.filter(app => app.date > todayStr).slice(0, 8), [sortedUpcoming, todayStr]);

  const in7DaysDate = new Date(`${todayStr}T12:00:00`);
  in7DaysDate.setDate(in7DaysDate.getDate() + 7);
  const in7DaysStr = in7DaysDate.toISOString().slice(0, 10);
  const upcoming7Days = sortedUpcoming.filter(app => app.date <= in7DaysStr).length;

  const totalToday = activeTodayApps.length;
  const attendedCount = activeTodayApps.filter(app => app.status === "Atendido").length;
  const pendingConfirmation = sortedUpcoming.filter(app => app.status === "Agendado" || app.confirmationStatus === "pending").length;

  const nextApp = useMemo(() => {
    const now = new Date();
    return sortedUpcoming
      .filter(app => app.status === "Confirmado" || app.status === "Agendado")
      .filter(app => appointmentDateTime(app).getTime() >= now.getTime() - 15 * 60000)
      .sort((a, b) => appointmentDateTime(a).getTime() - appointmentDateTime(b).getTime())[0];
  }, [sortedUpcoming]);

  const formatCountdown = (target: Date) => {
    const diffMinutes = Math.round((target.getTime() - Date.now()) / 60000);
    const abs = Math.abs(diffMinutes);
    const label = abs >= 60 ? `${Math.floor(abs / 60)}h ${abs % 60}min` : `${abs} min`;
    if (diffMinutes > 0) return `em ${label}`;
    if (diffMinutes === 0) return "agora";
    return `atrasado ${label}`;
  };

  const countdownChipClass = (target: Date) => {
    const diffMinutes = Math.round((target.getTime() - Date.now()) / 60000);
    if (diffMinutes < 0) return "bg-red-50 text-red-700 border border-red-200";
    if (diffMinutes <= 60) return "bg-amber-50 text-amber-800 border border-amber-200";
    return "bg-green-50 text-green-800 border border-green-200";
  };

  const activeClinicalReminders = useMemo(() => {
    return clinicalReminders
      .filter(reminder => reminder.status === "Aberto")
      .filter(reminder => activeFilterId === "todas" || !reminder.professionalId || reminder.professionalId === activeFilterId)
      .sort((a, b) => `${a.dueDate || "9999-99-99"} ${a.dueTime || "99:99"}`.localeCompare(`${b.dueDate || "9999-99-99"} ${b.dueTime || "99:99"}`));
  }, [activeFilterId, clinicalReminders]);

  const resetReminderForm = () => {
    setReminderTitle("");
    setReminderDescription("");
    setReminderPriority("Media");
    setReminderDueDate("");
    setReminderDueTime("");
    setReminderPatientId("");
    setReminderProfessionalId(activeFilterId === "todas" ? "" : activeFilterId);
  };

  const handleCreateReminder = async (event: React.FormEvent) => {
    event.preventDefault();
    await onCreateClinicalReminder({
      title: reminderTitle,
      description: reminderDescription,
      priority: reminderPriority,
      dueDate: reminderDueDate || undefined,
      dueTime: reminderDueTime || undefined,
      patientId: reminderPatientId || undefined,
      professionalId: reminderProfessionalId || undefined
    });
    resetReminderForm();
    setShowReminderModal(false);
  };

  const handleEditReminder = async (reminder: ClinicalReminder) => {
    const title = window.prompt("Titulo do lembrete", reminder.title);
    if (!title) return;
    const description = window.prompt("Descricao do lembrete", reminder.description) || "";
    await onUpdateClinicalReminder({
      ...reminder,
      title,
      description
    });
  };

  const handleQuickConfirm = async (app: Appointment) => {
    setConfirmingId(app.id);
    try {
      await onConfirmAttendance(app);
    } finally {
      setConfirmingId("");
    }
  };

  const patientName = (patientId?: string) => patients.find(patient => patient.id === patientId)?.name;
  const patientById = (patientId?: string) => patients.find(patient => patient.id === patientId);
  const dueNowCount = activeClinicalReminders.filter(r => r.dueDate && r.dueDate <= todayStr).length;
  const visibleReminders = showAllReminders ? activeClinicalReminders : activeClinicalReminders.slice(0, 5);

  const reminderWhatsappText = (reminder: ClinicalReminder) => {
    const first = (patientName(reminder.patientId) || "").split(" ")[0];
    return `Oi, ${first}! Tudo bem? 💛 Aqui é do ${settings.clinicName}. Passando para lembrar de você: ${reminder.title.charAt(0).toLowerCase()}${reminder.title.slice(1)}. Quer que eu veja um horário?`;
  };

  const postponeReminder = (reminder: ClinicalReminder, days: number) => {
    const base = reminder.dueDate && reminder.dueDate > todayStr ? reminder.dueDate : todayStr;
    void onUpdateClinicalReminder({ ...reminder, dueDate: addInterval(base, days, "dias") });
  };

  const quickDue = (amount: number, unit: ReminderUnit) => setReminderDueDate(addInterval(todayStr, amount, unit));

  const getGreeting = () => {
    const hours = new Date().getHours();
    if (hours < 12) return "Bom dia";
    if (hours < 18) return "Boa tarde";
    return "Boa noite";
  };

  const renderAppointmentRow = (app: Appointment, dimmed = false) => {
    const prof = professionals.find(p => p.id === app.professionalId);
    const profColor = prof ? prof.color : "#2b2410";

    let statusBg = "bg-[#EEEEEE] text-[#666666]";
    if (app.status === "Confirmado") statusBg = "bg-[#DDE6DD] text-[#3E523E]";
    if (app.status === "Agendado") statusBg = "bg-[#F5EEDD] text-[#63532C]";
    if (app.status === "Atendido") statusBg = "bg-[#E6EEF4] text-[#2C4A63]";
    if (app.status === "Faltou") statusBg = "bg-[#FBEBEB] text-[#802B2B]";

    return (
      <div
        key={app.id}
        onClick={() => onSelectAppointment(app)}
        className={`flex items-center p-4 rounded-2xl bg-[#fffdf8] border border-[#f6f0e4] hover:border-[#e3d6b8] cursor-pointer transition-all hover:shadow-sm ${dimmed ? "opacity-60" : ""}`}
      >
        <div className="w-1.5 h-10 rounded-full mr-3 shrink-0" style={{ backgroundColor: profColor }} />

        <div className="w-20 shrink-0 text-center border-r border-[#efe7d6] pr-3">
          <p className="text-[10px] font-semibold text-[#8a7e64]">{app.date === todayStr ? "Hoje" : app.date.split("-").reverse().slice(0, 2).join("/")}</p>
          <p className="text-sm font-bold text-[#2b2410]">{app.time}</p>
        </div>

        <div className="flex-1 min-w-0 pl-4">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-bold text-sm text-[#241f14] truncate">{app.patientName}</p>
            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${appointmentTypeChipClass(app.type)}`}>
              {app.type}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#F8F0DE] text-[#8A5A44]">
              {app.insurance || "Pagamento a definir"}
            </span>
            <span className="text-[9px] px-2 py-0.5 rounded-md font-bold text-white uppercase hidden sm:inline" style={{ backgroundColor: profColor }}>
              {prof ? prof.name.split(" ").slice(-1)[0] : "Profissional"}
            </span>
          </div>
          <p className="text-[11px] text-[#8a7e64] flex items-center gap-2 mt-0.5">
            <span>{app.patientPhone}</span>
            {app.notes && (
              <>
                <span>*</span>
                <span className="italic truncate max-w-[220px]">{app.notes}</span>
              </>
            )}
          </p>
          {app.confirmationStatus !== "confirmed" && (
            <p className={`text-[10px] mt-1 font-bold ${
              app.confirmationStatus === "declined" ? "text-red-700" : "text-amber-700"
            }`}>
              {app.confirmationStatus === "declined" ? "Cliente pediu reagendar" : "Aguardando confirmacao"}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-3">
          {app.status === "Agendado" ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void handleQuickConfirm(app);
              }}
              disabled={confirmingId === app.id}
              title="Confirmar que a cliente confirmou o atendimento"
              className="px-3 py-1.5 bg-green-50 border border-green-200 text-green-800 rounded-full text-[10px] font-bold inline-flex items-center gap-1 hover:bg-green-100 disabled:opacity-50"
            >
              <Check className="w-3 h-3" />
              {confirmingId === app.id ? "..." : "Confirmar"}
            </button>
          ) : null}
          <span className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-full tracking-wider ${statusBg}`}>
            {app.status}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-[32px] border border-[#efe7d6] shadow-sm">
        <div className="space-y-1">
          <h2 className="text-2xl font-serif text-[#241f14] leading-tight">
            {getGreeting()}, <span className="italic text-[#2b2410] font-semibold">{currentUser.name}</span>
          </h2>
          <p className="text-xs text-[#8a7e64]">
            {activeProfessionalOptions.length} profissionais ativas na agenda de hoje.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={onOpenNewAppointment}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#2b2410] text-white rounded-full text-xs font-semibold shadow-md hover:bg-[#1a160b] active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Agendamento</span>
          </button>
          <button
            onClick={onOpenNewPatient}
            className="flex items-center gap-2 px-5 py-2.5 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-full text-xs font-semibold hover:bg-[#faf7f0] active:scale-95 transition-all"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nova Cliente</span>
          </button>
        </div>
      </div>

      {nextApp && (
        <div className="bg-white rounded-[32px] border border-[#efe7d6] shadow-sm p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#f6f0e4] border border-[#E4D9C0] flex items-center justify-center text-[#2b2410] shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase tracking-widest font-extrabold text-[#B08C2C]">Proximo atendimento</span>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${countdownChipClass(appointmentDateTime(nextApp))}`}>
                  {formatCountdown(appointmentDateTime(nextApp))}
                </span>
              </div>
              <p className="font-serif text-2xl text-[#241f14] mt-1 truncate">{nextApp.patientName}</p>
              <div className="flex items-center gap-2 flex-wrap mt-2">
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${appointmentTypeChipClass(nextApp.type)}`}>
                  {nextApp.type}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#F8F0DE] text-[#8A5A44]">
                  {nextApp.insurance || "Pagamento a definir"}
                </span>
                <span className="text-xs text-[#8a7e64] font-bold">
                  {nextApp.date === todayStr ? "Hoje" : displayDateBR(nextApp.date)} as {nextApp.time} - {nextApp.endTime}
                </span>
                <span className="text-[9px] px-2 py-0.5 rounded-md font-bold text-white uppercase" style={{ backgroundColor: professionals.find(p => p.id === nextApp.professionalId)?.color || "#2b2410" }}>
                  {professionals.find(p => p.id === nextApp.professionalId)?.name || "Profissional"}
                </span>
                {nextApp.patientPhone && (
                  <span className="text-xs text-[#8a7e64]">{nextApp.patientPhone}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex gap-2 shrink-0">
            {nextApp.status === "Agendado" && (
              <button
                type="button"
                onClick={() => void handleQuickConfirm(nextApp)}
                disabled={confirmingId === nextApp.id}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-green-50 border border-green-200 text-green-800 rounded-lg text-xs font-bold hover:bg-green-100 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {confirmingId === nextApp.id ? "Confirmando..." : "Confirmar"}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectAppointment(nextApp)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#2b2410] text-white rounded-lg text-xs font-bold hover:bg-[#1a160b]"
            >
              Ver detalhes
            </button>
          </div>
        </div>
      )}

      {currentUser.role !== "Profissional" && (
        <div className="bg-white border border-[#efe7d6] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#2b2410] uppercase tracking-wider">
            <Filter className="w-4 h-4 text-[#B08C2C]" />
            <span>Exibir agenda de</span>
          </div>
          <select
            value={selectedProfId}
            onChange={(e) => setSelectedProfId(e.target.value)}
            className="bg-[#faf7f0] border border-[#efe7d6] rounded-xl px-4 py-2 text-xs font-bold text-[#241f14] outline-none"
          >
            <option value="todas">Todas as profissionais</option>
            {activeProfessionalOptions.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="bg-white p-3 sm:p-5 rounded-2xl sm:rounded-3xl shadow-sm border border-[#efe7d6] space-y-1 sm:space-y-1.5 min-w-0">
          <div className="flex items-center justify-between">
            <p className="text-[9px] sm:text-[10px] leading-tight uppercase tracking-wider text-[#a89a78] font-bold">Horários de Hoje</p>
            <Calendar className="hidden sm:block w-4 h-4 text-[#2b2410]" />
          </div>
          <p className="text-2xl sm:text-3xl font-serif sm:mt-1 text-[#241f14]">{totalToday}</p>
          <p className="text-[10px] sm:text-xs text-[#8a7e64]">
            <span className="text-green-700 font-bold">{attendedCount}</span> finalizadas / {totalToday - attendedCount} restantes
          </p>
        </div>

        <div className="bg-white p-3 sm:p-5 rounded-2xl sm:rounded-3xl shadow-sm border border-[#efe7d6] space-y-1 sm:space-y-1.5 min-w-0">
          <div className="flex items-center justify-between">
            <p className="text-[9px] sm:text-[10px] leading-tight uppercase tracking-wider text-[#a89a78] font-bold">Proximos 7 Dias</p>
            <Clock className="hidden sm:block w-4 h-4 text-[#B08C2C]" />
          </div>
          <p className="text-2xl sm:text-3xl font-serif sm:mt-1 text-[#241f14]">{upcoming7Days}</p>
          <p className="hidden sm:block text-xs text-[#8a7e64]">Ate {displayDateBR(in7DaysStr)} no filtro atual</p>
        </div>

        <div className="bg-white p-3 sm:p-5 rounded-2xl sm:rounded-3xl shadow-sm border border-[#efe7d6] space-y-1 sm:space-y-1.5 min-w-0">
          <div className="flex items-center justify-between">
            <p className="text-[9px] sm:text-[10px] leading-tight uppercase tracking-wider text-[#a89a78] font-bold">Aguardando Confirmacao</p>
            <CheckCircle className="hidden sm:block w-4 h-4 text-[#B08C2C]" />
          </div>
          <p className="text-2xl sm:text-3xl font-serif sm:mt-1 text-[#241f14]">{pendingConfirmation}</p>
          <p className="hidden sm:block text-xs text-[#8a7e64]">Proximos agendamentos nao confirmados</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        <div className="lg:col-span-8">
          <AgendaPanel
            appointments={appointments.filter(isActiveFilterMatch)}
            professionals={professionals}
            todayStr={todayStr}
            onSelectAppointment={onSelectAppointment}
            onConfirm={(app) => void handleQuickConfirm(app)}
            confirmingId={confirmingId}
          />
        </div>

        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-[#f6f0e4] p-5 rounded-[32px] border border-[#efe7d6]/60 space-y-4 flex-1">
            <div className="flex items-center justify-between gap-3">
              <h4 className="font-serif text-lg text-[#2b2410] flex items-center gap-2">
                <HeartHandshake className="w-5 h-5 text-[#B08C2C]" />
                Lembretes
                {dueNowCount > 0 && (
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold font-sans">{dueNowCount} para hoje</span>
                )}
              </h4>
              <button
                type="button"
                onClick={() => {
                  resetReminderForm();
                  setShowReminderModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-xl text-[10px] font-bold hover:bg-[#faf7f0]"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo
              </button>
            </div>

            {activeClinicalReminders.length === 0 ? (
              <p className="text-xs text-[#8a7e64] italic leading-relaxed">
                Nenhum lembrete aberto para este filtro.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {visibleReminders.map(reminder => {
                  const badge = dueBadge(reminder.dueDate);
                  const client = patientById(reminder.patientId);
                  const isDue = !!reminder.dueDate && reminder.dueDate <= todayStr;
                  return (
                  <li key={reminder.id} className={`border rounded-2xl p-3 text-xs space-y-2 ${isDue ? "bg-white border-[#B08C2C]/50 shadow-sm" : "bg-white/70 border-[#efe7d6]"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {client && <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#B08C2C] flex items-center gap-1"><BellRing className="w-3 h-3" />{client.name}</p>}
                        <p className="font-bold text-[#241f14] mt-0.5">{reminder.title}</p>
                        {reminder.description && <p className="text-[#8a7e64] mt-1 leading-relaxed">{reminder.description}</p>}
                      </div>
                      <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[10px] text-[#8a7e64]">
                      {reminder.dueDate && <span>{reminder.dueDate.split("-").reverse().join("/")}{reminder.dueTime ? ` às ${reminder.dueTime}` : ""}</span>}
                      {client?.phone && <span>{client.phone}</span>}
                    </div>
                    {client?.phone && (
                      <a
                        href={whatsappLink(client.phone, reminderWhatsappText(reminder))}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-1.5 w-full py-2 bg-[#25D366] text-white rounded-lg text-[11px] font-bold hover:brightness-95"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Chamar no WhatsApp
                      </a>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleEditReminder(reminder)}
                        className="px-3 py-1.5 bg-white border border-[#e3d6b8] text-[#2b2410] rounded-lg text-[10px] font-bold"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdateClinicalReminder({ ...reminder, status: "Concluido" })}
                        className="px-3 py-1.5 bg-[#2b2410] text-white rounded-lg text-[10px] font-bold"
                      >
                        Concluir
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdateClinicalReminder({ ...reminder, status: "Arquivado" })}
                        className="px-3 py-1.5 bg-white border border-[#e3d6b8] text-[#2b2410] rounded-lg text-[10px] font-bold"
                      >
                        Arquivar
                      </button>
                      <button
                        type="button"
                        onClick={() => postponeReminder(reminder, 7)}
                        className="px-3 py-1.5 bg-white border border-[#e3d6b8] text-[#2b2410] rounded-lg text-[10px] font-bold"
                      >
                        Adiar 7 dias
                      </button>
                    </div>
                  </li>
                  );
                })}
              </ul>
            )}
            {activeClinicalReminders.length > 5 && (
              <button type="button" onClick={() => setShowAllReminders(v => !v)} className="w-full text-[11px] font-bold text-[#2b2410] underline underline-offset-2">
                {showAllReminders ? "Mostrar menos" : `Ver todos (${activeClinicalReminders.length})`}
              </button>
            )}
          </div>
        </div>

      </div>

      {showReminderModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] border border-[#efe7d6] shadow-2xl w-full max-w-lg p-8 space-y-6 animate-scale-up">
            <div className="flex justify-between items-center border-b border-[#faf7f0] pb-4">
              <h3 className="font-serif text-2xl text-[#2b2410] italic font-semibold">Novo Lembrete</h3>
              <button onClick={() => setShowReminderModal(false)} className="text-xs text-[#a89a78] hover:text-[#2b2410] font-bold">Fechar</button>
            </div>
            <form onSubmit={handleCreateReminder} className="space-y-4">
              <input value={reminderTitle} onChange={(e) => setReminderTitle(e.target.value)} placeholder="Titulo do lembrete" className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" required />
              <textarea value={reminderDescription} onChange={(e) => setReminderDescription(e.target.value)} placeholder="Descricao ou orientacao" rows={3} className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={reminderPriority} onChange={(e) => setReminderPriority(e.target.value as ClinicalReminder["priority"])} className="bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm">
                  <option value="Baixa">Baixa</option>
                  <option value="Media">Media</option>
                  <option value="Alta">Alta</option>
                </select>
                <input type="date" value={reminderDueDate} onChange={(e) => setReminderDueDate(e.target.value)} className="bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" />
                <input type="time" value={reminderDueTime} onChange={(e) => setReminderDueTime(e.target.value)} className="bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-[#8a7e64] mr-1">Lembrar daqui a:</span>
                {([[7, "dias", "7 dias"], [15, "dias", "15 dias"], [30, "dias", "30 dias"], [2, "meses", "2 meses"], [3, "meses", "3 meses"], [6, "meses", "6 meses"]] as [number, ReminderUnit, string][]).map(([amount, unit, label]) => (
                  <button key={label} type="button" onClick={() => quickDue(amount, unit)} className={`px-2.5 py-1 rounded-full border font-bold ${reminderDueDate === addInterval(todayStr, amount, unit) ? "bg-[#B08C2C] text-white border-[#B08C2C]" : "bg-white border-[#e3d6b8] text-[#2b2410]"}`}>{label}</button>
                ))}
              </div>
              <select value={reminderPatientId} onChange={(e) => setReminderPatientId(e.target.value)} className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm">
                <option value="">Sem cliente vinculada</option>
                {patients.map(patient => <option key={patient.id} value={patient.id}>{patient.name}</option>)}
              </select>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setShowReminderModal(false)} className="px-5 py-3 border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-bold">Cancelar</button>
                <button type="submit" className="px-6 py-3 bg-[#2b2410] text-white rounded-2xl text-xs font-bold">Salvar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
