import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Appointment, BookingContext, CalBookingSuccess, ClinicSettings, Contact, Patient, Professional, ProfessionalEventType, SystemUser } from "../types";
import { CalInlineEmbed } from "./CalInlineEmbed";
import { DemoBookingCalendar, NewReminderInput } from "./DemoBookingCalendar";
import { SALON_SERVICE_CATALOG } from "../data/mockData";
import { normalizePhone } from "../utils/phone";
import { ArrowLeft, BookOpenCheck, CalendarCheck2, CalendarDays, CalendarPlus, CheckCircle2, ExternalLink, LoaderCircle, RefreshCw, Search, UserRound, UserRoundCheck, X } from "lucide-react";

interface ScheduleViewProps {
  appointments: Appointment[];
  patients: Patient[];
  contacts: Contact[];
  professionals: Professional[];
  eventTypes?: ProfessionalEventType[];
  currentUser: SystemUser;
  settings: ClinicSettings;
  onOpenNewPatient: () => void;
  bookingContext?: BookingContext;
  bookingPatient?: Patient;
  bookingContact?: Contact;
  preferredProfessionalId?: string;
  onClearBookingContext: () => void;
  onSyncCalBooking: (booking: CalBookingSuccess) => Promise<Appointment | null>;
  onCreateAppointment: (draft: Omit<Appointment, "id">) => Promise<Appointment>;
  onViewAppointment: (appointment: Appointment) => void;
  onCreatePatient?: (name: string, phone: string) => Promise<Patient>;
  onCreateReminder?: (reminder: NewReminderInput) => Promise<unknown>;
  onBackToDashboard: () => void;
  onStartNewBooking: (professionalId: string) => void;
}

interface CompletedBookingState {
  booking: CalBookingSuccess;
  patientName: string;
  patientPhone: string;
}


export const ScheduleView: React.FC<ScheduleViewProps> = ({
  appointments,
  patients,
  contacts,
  professionals,
  eventTypes = [],
  currentUser,
  settings,
  onOpenNewPatient,
  bookingContext,
  bookingPatient,
  bookingContact,
  preferredProfessionalId,
  onClearBookingContext,
  onSyncCalBooking,
  onCreateAppointment,
  onViewAppointment,
  onCreatePatient,
  onCreateReminder,
  onBackToDashboard,
  onStartNewBooking
}) => {
  const defaultProfessionalId = useMemo(() => {
    if (currentUser.role !== "Profissional") return "";
    const match = professionals.find((professional) => professional.email === currentUser.email && professional.active);
    return match?.id || "";
  }, [currentUser, professionals]);

  const visibleProfessionals = useMemo(() => {
    const activeProfessionals = professionals.filter((professional) => professional.active);
    if (currentUser.role !== "Profissional") return activeProfessionals;
    return activeProfessionals.filter((professional) => professional.id === defaultProfessionalId);
  }, [currentUser, defaultProfessionalId, professionals]);

  const [selectedProfessionalId, setSelectedProfessionalId] = useState(defaultProfessionalId || visibleProfessionals[0]?.id || "");
  const [visitedProfessionalIds, setVisitedProfessionalIds] = useState<string[]>([]);
  const [completedBooking, setCompletedBooking] = useState<CompletedBookingState | null>(null);
  const [syncedAppointment, setSyncedAppointment] = useState<Appointment | null>(null);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "delayed">("idle");
  const [embedInstanceKey, setEmbedInstanceKey] = useState(0);
  const mountedRef = useRef(true);

  const todayLocalISO = () => new Intl.DateTimeFormat("en-CA", {
    timeZone: settings.timezone || "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const [selectedKind, setSelectedKind] = useState<"curta" | "longa">("curta");
  const [selectedServiceName, setSelectedServiceName] = useState(SALON_SERVICE_CATALOG[0].name);
  const selectedService = SALON_SERVICE_CATALOG.find((item) => item.name === selectedServiceName);
  const [showQuickModal, setShowQuickModal] = useState(false);
  const [quickProfessionalId, setQuickProfessionalId] = useState("");
  const [quickPatientSearch, setQuickPatientSearch] = useState("");
  const [quickPatientId, setQuickPatientId] = useState("");
  const [quickManualName, setQuickManualName] = useState("");
  const [quickManualPhone, setQuickManualPhone] = useState("");
  const [quickDate, setQuickDate] = useState(todayLocalISO());
  const [quickTime, setQuickTime] = useState("");
  const [quickDuration, setQuickDuration] = useState<30 | 60>(30);
  const [quickType, setQuickType] = useState("Corte");
  const [quickNotes, setQuickNotes] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState("");

  const [calPatientSearch, setCalPatientSearch] = useState("");
  const [calPatientId, setCalPatientId] = useState("");

  useEffect(() => {
    if (bookingPatient?.id) setCalPatientId(bookingPatient.id);
  }, [bookingPatient?.id]);

  const normalizeSearchValue = (value: string) =>
    value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

  const filterPatientsByTerm = (term: string) => {
    const normalized = normalizeSearchValue(term);
    if (!normalized) return patients;
    const digits = term.replace(/\D/g, "");
    return patients.filter(patient =>
      normalizeSearchValue(patient.name).includes(normalized) ||
      (digits.length > 0 && (patient.normalizedPhone || normalizePhone(patient.phone)).includes(digits))
    );
  };

  const filteredQuickPatients = useMemo(() => filterPatientsByTerm(quickPatientSearch), [patients, quickPatientSearch]);
  const filteredCalPatients = useMemo(() => filterPatientsByTerm(calPatientSearch), [patients, calPatientSearch]);

  const selectedCalPatient = useMemo(
    () => patients.find(patient => patient.id === calPatientId) || null,
    [patients, calPatientId]
  );

  const selectedCalContact = useMemo(() => {
    if (!selectedCalPatient) return undefined;
    const phone = selectedCalPatient.normalizedPhone || normalizePhone(selectedCalPatient.phone);
    return contacts.find(contact =>
      (contact.patientId && contact.patientId === selectedCalPatient.id) ||
      (contact.normalizedPhone && contact.normalizedPhone === phone)
    );
  }, [contacts, selectedCalPatient]);

  const effectiveBookingPatient = bookingPatient || selectedCalPatient || undefined;
  const effectiveBookingContact = bookingContact || selectedCalContact || undefined;
  const effectiveBookingContext = bookingContext ||
    (selectedCalPatient ? { patientId: selectedCalPatient.id, intent: "new" as const } : undefined);

  const appointmentTypeOptions = useMemo(() => {
    const configured = (settings.appointmentTypes || []).filter(Boolean);
    return configured.length > 0 ? configured : ["Corte", "Escova", "Coloração", "Hidratação"];
  }, [settings.appointmentTypes]);

  const addMinutesToTime = (time: string, minutes: number) => {
    const [hours, minutesPart] = time.split(":").map(Number);
    const total = hours * 60 + minutesPart + minutes;
    const resultHours = Math.floor(total / 60) % 24;
    const resultMinutes = total % 60;
    return `${String(resultHours).padStart(2, "0")}:${String(resultMinutes).padStart(2, "0")}`;
  };

  const openQuickModal = () => {
    setQuickProfessionalId(selectedProfessional?.id || visibleProfessionals[0]?.id || "");
    setQuickPatientSearch("");
    setQuickPatientId(bookingPatient?.id || "");
    setQuickManualName("");
    setQuickManualPhone("");
    setQuickDate(todayLocalISO());
    setQuickTime("");
    setQuickDuration(30);
    setQuickType(appointmentTypeOptions[0]);
    setQuickNotes("");
    setQuickError("");
    setShowQuickModal(true);
  };

  const handleQuickBooking = async (event: React.FormEvent) => {
    event.preventDefault();
    setQuickError("");

    if (!quickProfessionalId) {
      setQuickError("Selecione a profissional.");
      return;
    }
    if (!quickPatientId && (!quickManualName.trim() || !quickManualPhone.trim())) {
      setQuickError("Selecione uma cliente cadastrada ou informe nome e telefone do nova cliente.");
      return;
    }
    if (!quickDate || !quickTime) {
      setQuickError("Informe a data e o horario do atendimento.");
      return;
    }

    const endTime = addMinutesToTime(quickTime, quickDuration);
    const conflict = appointments.find((appointment) =>
      appointment.professionalId === quickProfessionalId &&
      appointment.date === quickDate &&
      appointment.status !== "Cancelado" &&
      appointment.time &&
      appointment.endTime &&
      appointment.time < endTime &&
      quickTime < appointment.endTime
    );
    if (conflict) {
      setQuickError(`Conflito de horario: ${conflict.patientName} ja tem atendimento das ${conflict.time} as ${conflict.endTime} com esta profissional.`);
      return;
    }

    const patient = patients.find((item) => item.id === quickPatientId);
    const draft: Omit<Appointment, "id"> = {
      patientId: patient?.id || "",
      patientName: patient?.name || quickManualName.trim(),
      patientPhone: patient?.phone || quickManualPhone.trim(),
      professionalId: quickProfessionalId,
      date: quickDate,
      time: quickTime,
      endTime,
      duration: quickDuration,
      type: quickType,
      status: "Agendado",
      notes: quickNotes.trim(),
      source: "internal",
      confirmationStatus: "pending"
    };

    setQuickSaving(true);
    try {
      const created = await onCreateAppointment(draft);
      setShowQuickModal(false);
      onViewAppointment(created);
    } catch (error) {
      setQuickError(error instanceof Error ? error.message : "Nao foi possivel criar o agendamento.");
    } finally {
      setQuickSaving(false);
    }
  };

  const selectedProfessional = useMemo(() => {
    return visibleProfessionals.find((professional) => professional.id === selectedProfessionalId) || visibleProfessionals[0];
  }, [selectedProfessionalId, visibleProfessionals]);

  useEffect(() => {
    if (!selectedProfessional?.id) return;
    setVisitedProfessionalIds((current) =>
      current.includes(selectedProfessional.id) ? current : [...current, selectedProfessional.id]
    );
  }, [selectedProfessional?.id]);

  useEffect(() => {
    if (!defaultProfessionalId || selectedProfessionalId) return;
    setSelectedProfessionalId(defaultProfessionalId);
  }, [defaultProfessionalId, selectedProfessionalId]);

  useEffect(() => {
    if (!preferredProfessionalId) return;
    if (!visibleProfessionals.some((professional) => professional.id === preferredProfessionalId)) return;
    setSelectedProfessionalId(preferredProfessionalId);
  }, [preferredProfessionalId, visibleProfessionals]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const mountedProfessionals = useMemo(() => {
    return visibleProfessionals.filter((professional) =>
      professional.id === selectedProfessional?.id || visitedProfessionalIds.includes(professional.id)
    );
  }, [selectedProfessional?.id, visibleProfessionals, visitedProfessionalIds]);

  const selectedTodayCount = useMemo(() => {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: settings.timezone || "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
    return appointments.filter((appointment) =>
      appointment.date === today &&
      appointment.status !== "Cancelado" &&
      (!selectedProfessional?.id || appointment.professionalId === selectedProfessional.id)
    ).length;
  }, [appointments, selectedProfessional?.id, settings.timezone]);

  const syncBooking = useCallback(async (booking: CalBookingSuccess) => {
    if (!booking.uid) {
      setSyncStatus("delayed");
      return;
    }

    setSyncStatus("syncing");
    const appointment = await onSyncCalBooking(booking);
    if (!mountedRef.current) return;
    if (appointment) {
      setSyncedAppointment(appointment);
      setSyncStatus("synced");
    } else {
      setSyncStatus("delayed");
    }
  }, [onSyncCalBooking]);

  const handleBookingSuccessful = useCallback((booking: CalBookingSuccess) => {
    setCompletedBooking({
      booking,
      patientName: effectiveBookingPatient?.name || effectiveBookingContact?.name || "Agendamento Cal.com",
      patientPhone: effectiveBookingPatient?.phone || effectiveBookingContact?.phone || ""
    });
    setSyncedAppointment(null);
    void syncBooking(booking);
  }, [effectiveBookingContact?.name, effectiveBookingContact?.phone, effectiveBookingPatient?.name, effectiveBookingPatient?.phone, syncBooking]);

  const resetForNewBooking = (professionalId: string) => {
    setCompletedBooking(null);
    setSyncedAppointment(null);
    setSyncStatus("idle");
    setEmbedInstanceKey((current) => current + 1);
    onStartNewBooking(professionalId);
  };

  const formatBookingMoment = (value?: string) => {
    if (!value) return "Horario nao informado";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: settings.timezone || "America/Sao_Paulo",
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(parsed);
  };

  const doctorInitial = (name: string) => name.replace(/^dra?\.?\s*/i, "").trim().charAt(0).toUpperCase() || "D";
  const kindHints: Record<"curta" | "longa", string> = {
    curta: "Avaliacao e retorno",
    longa: "Limpeza, clareamento, restauracao e demais procedimentos"
  };
  const professionalEventTypes = eventTypes.filter((item) => item.professionalId === selectedProfessional?.id);
  const selectedEventType = professionalEventTypes.find((item) => item.kind === selectedKind);

  const upcomingForSelected = useMemo(() => {
    const today = todayLocalISO();
    return appointments
      .filter((item) =>
        (!selectedProfessional?.id || item.professionalId === selectedProfessional.id) &&
        item.status !== "Cancelado" &&
        item.date >= today
      )
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .slice(0, 6);
  }, [appointments, selectedProfessional?.id]);

  const stepTitle = (number: number, label: string) => (
    <h2 className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-widest text-[#2b2410]">
      <span className="w-6 h-6 rounded-full bg-[#2b2410] text-white text-[11px] flex items-center justify-center">{number}</span>
      {label}
    </h2>
  );

  const renderCompleted = (professional: Professional) => (
    <div className="rounded-3xl border border-green-200 bg-green-50/40 overflow-hidden">
      <div className="px-6 py-10 text-center">
        <div className="w-14 h-14 mx-auto rounded-full bg-green-100 border border-green-200 flex items-center justify-center text-green-700">
          <CalendarCheck2 className="w-7 h-7" />
        </div>
        <p className="text-[10px] uppercase font-extrabold tracking-widest text-green-700 mt-4">Agendamento concluido</p>
        <h2 className="font-serif text-2xl text-[#241f14] mt-1">
          {syncedAppointment?.patientName || completedBooking?.patientName}
        </h2>
        <p className="text-sm text-[#241f14] mt-3 capitalize">{formatBookingMoment(completedBooking?.booking.startTime)}</p>
        <p className="text-xs text-[#8a7e64] mt-1">
          {professional.name}
          {(syncedAppointment?.patientPhone || completedBooking?.patientPhone) ? ` - ${syncedAppointment?.patientPhone || completedBooking?.patientPhone}` : ""}
        </p>
        <div className={`mt-5 inline-flex items-center gap-2 text-xs font-semibold ${
          syncStatus === "synced" ? "text-green-700" : syncStatus === "delayed" ? "text-amber-800" : "text-[#8a7e64]"
        }`}>
          {syncStatus === "syncing" && <LoaderCircle className="w-4 h-4 animate-spin" />}
          {syncStatus === "synced" && <CheckCircle2 className="w-4 h-4" />}
          {syncStatus === "delayed" && <RefreshCw className="w-4 h-4" />}
          <span>
            {syncStatus === "synced"
              ? "Agendamento sincronizado com o painel."
              : syncStatus === "delayed"
                ? "O agendamento ainda nao apareceu no painel."
                : "Sincronizando com o painel..."}
          </span>
        </div>
        {syncStatus === "delayed" && completedBooking && (
          <button
            type="button"
            onClick={() => void syncBooking(completedBooking.booking)}
            className="block mx-auto mt-2 text-xs font-bold text-[#2b2410] underline underline-offset-4"
          >
            Tentar sincronizar novamente
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 px-6 pb-6">
        <button type="button" onClick={onBackToDashboard} className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-white border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-bold hover:bg-[#faf7f0]">
          <ArrowLeft className="w-4 h-4" />
          Voltar ao painel
        </button>
        <button type="button" onClick={() => syncedAppointment && onViewAppointment(syncedAppointment)} disabled={!syncedAppointment} className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#2b2410] text-white rounded-2xl text-xs font-bold disabled:opacity-40">
          <CalendarDays className="w-4 h-4" />
          Ver agendamento
        </button>
        <button type="button" onClick={() => resetForNewBooking(professional.id)} className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-white border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-bold hover:bg-[#faf7f0]">
          <RefreshCw className="w-4 h-4" />
          Novo agendamento
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold text-[#B08C2C] uppercase tracking-widest block mb-1">Agendamentos</span>
          <h1 className="font-serif text-3xl italic text-[#2b2410] font-semibold">Novo agendamento</h1>
          <p className="text-xs text-[#8a7e64] mt-1 max-w-xl">
            Escolha a profissional, a cliente e o tipo de atendimento. Depois selecione o dia e o horario no calendario.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="bg-white border border-[#efe7d6] rounded-2xl px-4 py-2.5 text-xs text-[#8a7e64] flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#B08C2C]" />
            <span>Hoje: <strong className="text-[#241f14]">{selectedTodayCount}</strong> horário(s)</span>
          </div>
          <button type="button" onClick={onOpenNewPatient} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-2xl text-xs font-bold hover:bg-[#faf7f0]">
            <UserRoundCheck className="w-4 h-4" />
            Nova cliente
          </button>
        </div>
      </header>

      {bookingContext && bookingPatient && (
        <div className="bg-[#f6f0e4] border border-[#E4D9C0] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider font-extrabold text-[#B08C2C]">
              {bookingContext.intent === "return" ? "Agendar retorno" : "Novo agendamento"} para
            </p>
            <p className="text-sm font-bold text-[#241f14] mt-1">{bookingPatient.name}</p>
            <p className="text-xs text-[#8a7e64] mt-0.5">{bookingPatient.phone}{bookingPatient.email ? ` - ${bookingPatient.email}` : ""}</p>
          </div>
          <button type="button" onClick={onClearBookingContext} className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-xl text-xs font-bold hover:bg-[#faf7f0]">
            <X className="w-3.5 h-3.5" />
            Limpar vinculo
          </button>
        </div>
      )}

      {visibleProfessionals.length === 0 ? (
        <div className="bg-white border border-dashed border-[#efe7d6] rounded-3xl p-10 text-center text-sm text-[#8a7e64]">
          Nenhuma profissional ativa disponível no painel.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <aside className="xl:col-span-4 space-y-4">
            <section className="bg-white border border-[#efe7d6] rounded-3xl p-5 shadow-sm space-y-3">
              {stepTitle(1, "Profissional")}
              <div className="grid grid-cols-1 gap-2">
                {visibleProfessionals.map((professional) => {
                  const active = selectedProfessional?.id === professional.id;
                  return (
                    <button
                      key={professional.id}
                      type="button"
                      onClick={() => setSelectedProfessionalId(professional.id)}
                      className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-all ${active ? "border-[#2b2410] bg-[#f6f0e4] shadow-sm" : "border-[#efe7d6] bg-white hover:bg-[#fffdf8]"}`}
                    >
                      <span className="w-10 h-10 rounded-full text-white font-bold flex items-center justify-center shrink-0" style={{ backgroundColor: professional.color || "#2b2410" }}>
                        {doctorInitial(professional.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-[#241f14] truncate">{professional.name}</span>
                        <span className="block text-[11px] text-[#8a7e64] truncate">{professional.specialty}</span>
                      </span>
                      {active && <CheckCircle2 className="w-5 h-5 text-[#2b2410] ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-white border border-[#efe7d6] rounded-3xl p-5 shadow-sm space-y-3">
              {stepTitle(2, "Cliente")}
              {selectedCalPatient ? (
                <div className="bg-[#f6f0e4] border border-[#E4D9C0] rounded-2xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#241f14] truncate">{selectedCalPatient.name}</p>
                      <p className="text-[11px] text-[#8a7e64] truncate">{selectedCalPatient.phone}{selectedCalPatient.email ? ` - ${selectedCalPatient.email}` : ""}</p>
                    </div>
                    <button type="button" onClick={() => setCalPatientId("")} className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-xl text-[10px] font-bold hover:bg-[#faf7f0]">
                      <X className="w-3 h-3" />
                      Trocar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#F8F0DE] text-[#8A5A44]">
                      Pagamento: {selectedCalPatient.insurance || "escolher no calendario"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-green-50 text-green-800 border border-green-200">
                      Dados preenchidos no calendario
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#a89a78] absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={calPatientSearch}
                      onChange={(event) => setCalPatientSearch(event.target.value)}
                      placeholder="Buscar por nome ou telefone..."
                      className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl pl-11 pr-4 py-3 text-sm outline-none focus:border-[#2b2410]"
                    />
                  </div>
                  <select
                    value={calPatientId}
                    onChange={(event) => setCalPatientId(event.target.value)}
                    className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm outline-none focus:border-[#2b2410]"
                  >
                    <option value="">Preencher os dados no calendario</option>
                    {filteredCalPatients.slice(0, 200).map((patient) => (
                      <option key={patient.id} value={patient.id}>{patient.name} - {patient.phone}</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#a89a78] leading-relaxed">
                    Ao escolher uma cliente, nome, telefone, e-mail ja vao preenchidos no calendario.
                  </p>
                </>
              )}
            </section>

            <section className="bg-white border border-[#efe7d6] rounded-3xl p-5 shadow-sm space-y-3">
              {stepTitle(3, "Tipo de atendimento")}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2 max-h-[420px] overflow-y-auto pr-1">
                {SALON_SERVICE_CATALOG.map((item) => {
                  const active = selectedServiceName === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setSelectedServiceName(item.name)}
                      className={`p-3 rounded-2xl border text-left transition-all ${active ? "border-[#2b2410] bg-[#f6f0e4] shadow-sm" : "border-[#efe7d6] bg-white hover:bg-[#fffdf8]"}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#241f14]">{item.name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-[#e3d6b8] text-[#2b2410] shrink-0">{item.minutes >= 60 ? `${Math.floor(item.minutes / 60)}h${item.minutes % 60 ? String(item.minutes % 60).padStart(2, "0") : ""}` : `${item.minutes} min`}</span>
                      </span>
                      <span className="block text-[11px] text-[#8a7e64] mt-1">{item.hint} · <span className="text-[#B08C2C] font-semibold">{item.price}</span></span>
                    </button>
                  );
                })}
              </div>
            </section>
          </aside>

          <div className="xl:col-span-8 space-y-6">
            <section id="cal-official-booking" className="bg-white border border-[#efe7d6] rounded-3xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-[#f6f0e4] bg-[#fffdf8] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-extrabold text-[#B08C2C] uppercase tracking-widest mr-1">Passo 4 - Dia e horario</span>
                  {selectedProfessional && (
                    <span className="text-[10px] px-2.5 py-1 rounded-full font-bold text-white uppercase" style={{ backgroundColor: selectedProfessional.color || "#2b2410" }}>
                      {selectedProfessional.name}
                    </span>
                  )}
                  {selectedService && (
                    <span className="text-[10px] px-2.5 py-1 rounded-full font-bold bg-[#f6f0e4] text-[#2b2410] border border-[#E4D9C0]">
                      {selectedService.name}
                    </span>
                  )}
                  {selectedCalPatient && (
                    <span className="text-[10px] px-2.5 py-1 rounded-full font-bold bg-[#F8F0DE] text-[#8A5A44]">
                      {selectedCalPatient.name}
                    </span>
                  )}
                </div>
                {selectedEventType?.calSlug && (
                  <a href={`https://cal.com/${selectedEventType.calSlug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#2b2410] hover:text-[#1a160b]">
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir em nova aba
                  </a>
                )}
              </div>
              <div className="p-4 sm:p-6">
                {mountedProfessionals.map((professional) => (
                  <div key={professional.id} className={selectedProfessional?.id === professional.id ? "block" : "hidden"}>
                    {completedBooking?.booking.professionalId === professional.id ? (
                      renderCompleted(professional)
                    ) : !professional.calConnected ? (
                      <DemoBookingCalendar
                        professional={professional}
                        service={selectedService}
                        patient={effectiveBookingPatient}
                        appointments={appointments}
                        settings={settings}
                        onCreateAppointment={onCreateAppointment}
                        onViewAppointment={onViewAppointment}
                        onCreatePatient={onCreatePatient}
                        onCreateReminder={onCreateReminder}
                      />
                    ) : (
                      <CalInlineEmbed
                        professional={professional}
                        insurance={effectiveBookingPatient?.insurance}
                        eventType={eventTypes.find((item) => item.professionalId === professional.id && item.kind === selectedKind)}
                        bookingContext={effectiveBookingContext}
                        bookingPatient={effectiveBookingPatient}
                        bookingContact={effectiveBookingContact}
                        instanceKey={embedInstanceKey}
                        onBookingSuccessful={handleBookingSuccessful}
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-[#efe7d6] rounded-3xl p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-xl italic text-[#2b2410] font-semibold">
                  Próximos horários {selectedProfessional ? `- ${selectedProfessional.name}` : ""}
                </h3>
                <span className="text-[11px] text-[#a89a78]">Para ver o horario livre antes de agendar</span>
              </div>
              {upcomingForSelected.length === 0 ? (
                <p className="text-sm text-[#a89a78] italic py-4 text-center">Nenhum horário marcado daqui para frente.</p>
              ) : (
                <div className="divide-y divide-[#f6f0e4]">
                  {upcomingForSelected.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onViewAppointment(item)}
                      className="w-full flex items-center gap-4 py-3 text-left hover:bg-[#fffdf8] rounded-xl px-2 transition-colors"
                    >
                      <span className="w-16 shrink-0 text-center">
                        <span className="block text-[10px] font-bold text-[#8a7e64]">{item.date.split("-").reverse().slice(0, 2).join("/")}</span>
                        <span className="block text-sm font-bold text-[#2b2410]">{item.time}</span>
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-bold text-[#241f14] truncate">{item.patientName}</span>
                        <span className="block text-[11px] text-[#8a7e64] truncate">{item.type} - {item.duration} min - {item.insurance || "Pagamento a definir"}</span>
                      </span>
                      <span className="px-2.5 py-1 text-[10px] font-bold uppercase rounded-full bg-[#F5EEDD] text-[#63532C] shrink-0">{item.status}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
