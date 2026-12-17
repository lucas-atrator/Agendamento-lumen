import React, { useState, useEffect } from "react";
import { 
  SystemUser, 
  Patient, 
  Appointment, 
  ClinicSettings, 
  Professional,
  Contact,
  TimeOffEntry,
  BookingContext,
  ProfessionalEventType,
  ClinicalReminder,
  AuthSession,
  CalBookingSuccess,
  WhatsAppStatus
} from "./types";
import {
  INITIAL_SETTINGS,
  INITIAL_CONTACTS,
  INITIAL_TIME_OFF
} from "./data/mockData";
import { apiClient } from "./services/apiClient";
import { normalizePhone } from "./utils/phone";

// Views imports
import { LoginScreen } from "./components/LoginScreen";
import { DashboardView } from "./components/DashboardView";
import { ScheduleView } from "./components/ScheduleView";
import { PeopleView } from "./components/PeopleView";
import { UserAdminView } from "./components/UserAdminView";
import { SettingsView } from "./components/SettingsView";
import { ProfileView } from "./components/ProfileView";
import { ProfessionalsView } from "./components/ProfessionalsView";
import { MetricsView } from "./components/MetricsView";
import { TimeOffView } from "./components/TimeOffView";
import { AppointmentDetailsModal } from "./components/AppointmentDetailsModal";
import { WhatsAppView } from "./components/WhatsAppView";
import { AvisosView } from "./components/AvisosView";

// Icons
import {
  LayoutDashboard,
  Calendar,
  Users,
  UserCheck,
  Settings,
  User,
  LogOut,
  Search,
  CheckCircle,
  Menu,
  X,
  Bell,
  Briefcase,
  TrendingUp,
  Heart,
  CalendarOff,
  MessageCircle,
  BellRing
} from "lucide-react";

const linkContactsToPatients = (contacts: Contact[], patients: Patient[]): Contact[] => {
  return contacts.map(contact => {
    const normalizedPhone = contact.normalizedPhone || normalizePhone(contact.phone);
    const matchedPatient = patients.find(patient => (patient.normalizedPhone || normalizePhone(patient.phone)) === normalizedPhone);
    return {
      ...contact,
      normalizedPhone,
      patientId: contact.patientId || matchedPatient?.id,
      professionalIds: contact.professionalIds || []
    };
  });
};

export default function App() {
  // Session states
  const [currentUser, setCurrentUser] = useState<SystemUser | null>(null);
  const [activeView, setActiveView] = useState<string>("dashboard");

  // Clinical data store states
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [clinicalReminders, setClinicalReminders] = useState<ClinicalReminder[]>([]);
  const [timeOff, setTimeOff] = useState<TimeOffEntry[]>([]);
  const [eventTypes, setEventTypes] = useState<ProfessionalEventType[]>([]);
  const [settings, setSettings] = useState<ClinicSettings>(INITIAL_SETTINGS);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Global search & UI states
  const [globalSearch, setGlobalSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [bookingContext, setBookingContext] = useState<BookingContext | undefined>();
  const [bookingPreferredProfessionalId, setBookingPreferredProfessionalId] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [whatsAppStatus, setWhatsAppStatus] = useState<WhatsAppStatus>();

  const hydrateData = (data: Awaited<ReturnType<typeof apiClient.bootstrap>>) => {
    const normalizedPatients = data.patients.map(p => ({
      ...p,
      normalizedPhone: p.normalizedPhone || normalizePhone(p.phone)
    }));
    setPatients(normalizedPatients);
    setAppointments(data.appointments);
    setUsers(data.users);
    setProfessionals(data.professionals);
    const contactsSource = data.mode === "demo" && data.contacts.length === 0 ? INITIAL_CONTACTS : data.contacts;
    const timeOffSource = data.mode === "demo" && data.timeOff.length === 0 ? INITIAL_TIME_OFF : data.timeOff;
    setContacts(linkContactsToPatients(contactsSource, normalizedPatients));
    setClinicalReminders(data.clinicalReminders || []);
    setTimeOff(timeOffSource);
    setEventTypes(data.eventTypes || []);
    setSettings(data.settings);
  };

  const loadAppData = async () => {
    const data = await apiClient.bootstrap();
    hydrateData(data);
    try {
      const synced = await apiClient.syncCalBookings();
      if (synced.appointments.length > 0) {
        setAppointments((current) => {
          const syncedIds = new Set(synced.appointments.map((item) => item.id));
          return [...synced.appointments, ...current.filter((item) => !syncedIds.has(item.id))];
        });
      }
    } catch {
      // Cached clinic data remains usable if Cal.com is temporarily unavailable.
    }
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(""), 3600);
  };

  // Load state from local storage or mock files on startup
  useEffect(() => {
    const load = async () => {
      const savedToken = window.sessionStorage.getItem("clinic_auth_token");
      if (!savedToken) {
        setLoadingData(false);
        return;
      }

      try {
        apiClient.setAuthToken(savedToken);
        const session = await apiClient.me();
        setCurrentUser(session.user);
        await loadAppData();
      } catch (error) {
        apiClient.setAuthToken("");
        setCurrentUser(null);
        setLoadError("");
      } finally {
        setLoadingData(false);
      }
    };

    load();

      // Set default initial logged-in user as Roberta (Recepção) or Lucas (Admin)
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setWhatsAppStatus(undefined);
      return;
    }

    const refreshStatus = async () => {
      try {
        setWhatsAppStatus(await apiClient.getWhatsAppStatus());
      } catch {
        setWhatsAppStatus({
          instanceName: "lumen",
          state: "unavailable",
          connected: false,
          configured: false,
          checkedAt: new Date().toISOString()
        });
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshStatus();
    };

    void refreshStatus();
    const interval = window.setInterval(refreshStatus, 30000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    let syncing = false;

    const refreshCalBookings = async () => {
      if (syncing) return;
      syncing = true;
      try {
        const result = await apiClient.syncCalBookings();
        if (result.appointments.length > 0) {
          setAppointments((current) => {
            const syncedIds = new Set(result.appointments.map((item) => item.id));
            return [...result.appointments, ...current.filter((item) => !syncedIds.has(item.id))];
          });
        }
      } catch {
        // Webhook and the next polling cycle remain available as fallbacks.
      } finally {
        syncing = false;
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshCalBookings();
    };

    const interval = window.setInterval(refreshCalBookings, 60000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [currentUser]);

  // Sync data stores helper
  const savePatients = (updatedList: Patient[]) => {
    const normalized = updatedList.map(p => ({ ...p, normalizedPhone: normalizePhone(p.phone) }));
    setPatients(normalized);
    setContacts(prev => linkContactsToPatients(prev, normalized));
    void apiClient.savePatients(normalized);
  };

  const saveAppointments = (updatedList: Appointment[]) => {
    setAppointments(updatedList);
    void apiClient.saveAppointments(updatedList);
  };

  const saveProfessionals = (updatedList: Professional[]) => {
    setProfessionals(updatedList);
    void apiClient.saveProfessionals(updatedList);
  };

  const saveSettings = (updated: ClinicSettings) => {
    setSettings(updated);
    void apiClient.saveSettings(updated);
  };

  const saveContacts = (updatedList: Contact[]) => {
    const linked = linkContactsToPatients(updatedList, patients);
    setContacts(linked);
    void apiClient.saveContacts(linked);
  };

  const saveTimeOff = (updatedList: TimeOffEntry[]) => {
    setTimeOff(updatedList);
  };

  // Add entity handlers
  const handleSavePerson = async (patient: Patient, contact: Contact | null) => {
    const normalizedPatient = { ...patient, normalizedPhone: normalizePhone(patient.phone) };
    const updatedPatients = patients.some((item) => item.id === normalizedPatient.id)
      ? patients.map((item) => item.id === normalizedPatient.id ? normalizedPatient : item)
      : [normalizedPatient, ...patients];
    setPatients(updatedPatients);
    await apiClient.savePatients(updatedPatients);

    if (contact) {
      const linkedContact: Contact = {
        ...contact,
        patientId: contact.patientId || normalizedPatient.id,
        normalizedPhone: normalizePhone(contact.phone || normalizedPatient.phone),
        updatedAt: new Date().toISOString()
      };
      const updatedContacts = contacts.some((item) => item.id === linkedContact.id)
        ? contacts.map((item) => item.id === linkedContact.id ? linkedContact : item)
        : [linkedContact, ...contacts];
      const linked = linkContactsToPatients(updatedContacts, updatedPatients);
      setContacts(linked);
      await apiClient.saveContacts(linked);
    }
  };

  // Cliente nova marcada pela agenda: reaproveita a ficha se o telefone ja existe.
  const handleQuickCreatePatient = async (name: string, phone: string) => {
    const normalized = normalizePhone(phone);
    const existing = patients.find(p => (p.normalizedPhone || normalizePhone(p.phone)) === normalized);
    if (existing) return existing;
    const patient: Patient = {
      id: `pat-${Date.now()}`,
      name,
      phone,
      normalizedPhone: normalized,
      importantNotes: "",
      quickNotes: "",
      absencesCount: 0,
      history: []
    };
    await handleSavePerson(patient, null);
    return patient;
  };

  // Importacao de planilha: grava as fichas (novas e atualizadas) e os lembretes de retorno.
  const handleImportClients = async (imported: Patient[], reminders: Omit<ClinicalReminder, "id" | "status" | "createdBy" | "createdAt" | "updatedAt" | "completedAt">[]) => {
    const byId = new Map(imported.map(p => [p.id, { ...p, normalizedPhone: normalizePhone(p.phone) }]));
    const merged = [
      ...imported.filter(p => !patients.some(existing => existing.id === p.id)).map(p => byId.get(p.id)!),
      ...patients.map(p => byId.get(p.id) || p)
    ];
    setPatients(merged);
    setContacts(prev => linkContactsToPatients(prev, merged));
    await apiClient.savePatients(merged);
    const created: ClinicalReminder[] = [];
    for (const reminder of reminders) {
      created.push(await apiClient.createClinicalReminder(reminder));
    }
    if (created.length) setClinicalReminders(current => [...created, ...current]);
    showToast(`${imported.length} clientes importadas${created.length ? ` e ${created.length} lembretes criados` : ""}.`);
  };

  const handleDeletePatient = (patientId: string) => {
    const updatedPatients = patients.filter(p => p.id !== patientId);
    savePatients(updatedPatients);
    // Remove related appointments as well to avoid orphaned slots
    const updatedApps = appointments.filter(app => app.patientId !== patientId);
    saveAppointments(updatedApps);
  };

  const handleAddUser = async (newUserData: Omit<SystemUser, "id" | "needsPasswordChange"> & { password: string }) => {
    const created = await apiClient.createUser(newUserData);
    setUsers(current => [...current, created]);
    showToast(`Usuario ${created.name} criado com acesso ativo.`);
  };

  const handleUpdateUser = async (updatedUser: SystemUser) => {
    const saved = await apiClient.updateUser(updatedUser);
    setUsers(current => current.map(u => u.id === saved.id ? saved : u));

    if (currentUser && currentUser.id === saved.id) {
      setCurrentUser(saved);
    }
  };

  const handleUpdateUserPassword = async (userId: string, password: string) => {
    const saved = await apiClient.updateUserPassword(userId, password);
    setUsers(current => current.map(u => u.id === saved.id ? saved : u));
    showToast(`Senha de ${saved.name} atualizada.`);
  };

  const handleDeleteUser = async (userId: string) => {
    await apiClient.deleteUser(userId);
    setUsers(current => current.filter(user => user.id !== userId));
    showToast("Usuario excluido.");
  };

  const handleUpdateMyPassword = async (currentPassword: string, newPassword: string) => {
    const saved = await apiClient.updateMyPassword(currentPassword, newPassword);
    setUsers(current => current.map(u => u.id === saved.id ? saved : u));
    setCurrentUser(saved);
  };

  const handleAddProfessional = (newProfData: Omit<Professional, "id">) => {
    const newProf: Professional = {
      ...newProfData,
      id: `prof-${Date.now()}`
    };
    const updated = [...professionals, newProf];
    saveProfessionals(updated);
  };

  const handleUpdateProfessional = (updatedProf: Professional) => {
    const updated = professionals.map(p => p.id === updatedProf.id ? updatedProf : p);
    saveProfessionals(updated);
  };

  // Login/logout logic
  const handleLogin = async (session: AuthSession) => {
    apiClient.setAuthToken(session.token);
    setCurrentUser(session.user);
    await loadAppData();
    setActiveView("dashboard");
  };

  const handleLogout = () => {
    void apiClient.logout().catch(() => undefined);
    apiClient.setAuthToken("");
    setCurrentUser(null);
    setBookingContext(undefined);
    setBookingPreferredProfessionalId("");
    setSelectedAppointment(null);
  };

  // Quick navigation helpers
  const handleSelectAppointmentFromDashboard = (app: Appointment) => {
    setSelectedAppointment(app);
  };

  const handleSyncCalBooking = async (booking: CalBookingSuccess): Promise<Appointment | null> => {
    setBookingContext(undefined);
    setBookingPreferredProfessionalId("");
    if (!booking.uid) return null;

    for (let attempt = 0; attempt < 10; attempt += 1) {
      try {
        const result = await apiClient.findCalAppointment(booking.uid, booking.professionalId);
        if (result.appointment) {
          setAppointments((current) => [
            result.appointment as Appointment,
            ...current.filter((item) => item.id !== result.appointment?.id)
          ]);
          return result.appointment;
        }
      } catch {
        // A transient API failure should not discard the successful Cal.com booking.
      }

      if (attempt < 9) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
      }
    }

    return null;
  };

  const handleCancelAppointment = async (appointment: Appointment, cancellationReason: string) => {
    const result = await apiClient.cancelAppointment(appointment.id, cancellationReason);
    setAppointments((current) => current.map((item) => item.id === result.appointment.id ? result.appointment : item));
    setSelectedAppointment(result.appointment);
    showToast(result.alreadyCancelled ? "O agendamento ja estava cancelado." : "Agendamento cancelado.");
    return result.appointment;
  };

  const handleConfirmAttendance = async (appointment: Appointment) => {
    const updated = await apiClient.updateAppointmentStatus(appointment.id, "Confirmado");
    setAppointments((current) => current.map((item) => item.id === updated.id ? updated : item));
    setSelectedAppointment((current) => current?.id === updated.id ? updated : current);
    showToast("Atendimento confirmado pela cliente.");
    return updated;
  };

  const handleSaveAppointmentNotes = async (appointment: Appointment, notes: string) => {
    const updated = await apiClient.updateAppointmentStatus(appointment.id, appointment.status, notes);
    setAppointments((current) => current.map((item) => item.id === updated.id ? updated : item));
    setSelectedAppointment(updated);
    showToast("Anotação do atendimento salva.");
    return updated;
  };

  const handleCreateAppointment = async (draft: Omit<Appointment, "id">) => {
    const appointment: Appointment = { ...draft, id: `app-${Date.now()}` };
    const updated = [appointment, ...appointments];
    setAppointments(updated);
    await apiClient.saveAppointments(updated);
    showToast("Agendamento criado com sucesso.");
    return appointment;
  };

  const findContactForPatient = (patient: Patient) => {
    const normalizedPhone = patient.normalizedPhone || normalizePhone(patient.phone);
    return contacts.find(contact =>
      contact.patientId === patient.id ||
      contact.normalizedPhone === normalizedPhone
    );
  };

  const openCalBookingArea = (preferredProfessionalId = "") => {
    setBookingPreferredProfessionalId(preferredProfessionalId);
    setActiveView("agenda");
    window.setTimeout(() => {
      document.getElementById("cal-official-booking")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  };

  const openCalBookingAreaForPatient = (patientId: string, intent: BookingContext["intent"]) => {
    const patient = patients.find(item => item.id === patientId);
    if (!patient) {
      openCalBookingArea();
      return;
    }

    const contact = findContactForPatient(patient);
    const linkedProfessionalIds = contact?.professionalIds || [];
    setBookingContext({ patientId, intent });
    showToast(`${patient.name} vinculado ao ${intent === "return" ? "agendamento de retorno" : "novo agendamento"}.`);
    openCalBookingArea(linkedProfessionalIds.length === 1 ? linkedProfessionalIds[0] : "");
  };

  const handleOpenNewAppointmentForPatient = (patientId: string) => {
    openCalBookingAreaForPatient(patientId, "new");
  };

  const handleOpenReturnForPatient = (patientId: string) => {
    openCalBookingAreaForPatient(patientId, "return");
  };

  const handleUpdateContact = (updatedContact: Contact) => {
    const updated = contacts.map(contact =>
      contact.id === updatedContact.id
        ? { ...updatedContact, normalizedPhone: normalizePhone(updatedContact.phone), updatedAt: new Date().toISOString() }
        : contact
    );
    saveContacts(updated);
  };

  const handleCreateClinicalReminder = async (
    reminder: Omit<ClinicalReminder, "id" | "status" | "createdBy" | "createdAt" | "updatedAt" | "completedAt">
  ) => {
    const created = await apiClient.createClinicalReminder(reminder);
    setClinicalReminders(current => [created, ...current]);
    showToast("Lembrete criado.");
    return created;
  };

  const handleUpdateClinicalReminder = async (reminder: ClinicalReminder) => {
    const saved = await apiClient.updateClinicalReminder(reminder);
    setClinicalReminders(current => current.map(item => item.id === saved.id ? saved : item));
  };

  const handleSaveTimeOffEntry = async (entry: Omit<TimeOffEntry, "id" | "source"> | TimeOffEntry) => {
    try {
      if ("id" in entry) {
        const updated = await apiClient.updateTimeOff(entry.professionalId, entry);
        saveTimeOff(timeOff.map(item => item.id === updated.id ? updated : item));
      } else {
        const created = await apiClient.createTimeOff(entry.professionalId, entry);
        setTimeOff(current => [created, ...current]);
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : "Nao foi possivel salvar a folga.");
    }
  };

  const handleDeleteTimeOffEntry = async (entry: TimeOffEntry) => {
    try {
      await apiClient.deleteTimeOff(entry.professionalId, entry.id);
      saveTimeOff(timeOff.filter(item => item.id !== entry.id));
    } catch (error) {
      alert(error instanceof Error ? error.message : "Nao foi possivel remover a folga.");
    }
  };

  // Global searching matching logic
  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    
    // Quick routing to either Patients or Agenda if matching content
    const normalized = globalSearch.toLowerCase();
    const hasPatientMatch = patients.some(p => p.name.toLowerCase().includes(normalized));
    
    if (hasPatientMatch) {
      setActiveView("pacientes");
    } else {
      setActiveView("agenda");
    }
  };

  if (loadingData) {
    return (
      <div className="min-h-screen bg-[#faf7f0] flex items-center justify-center text-[#2b2410] text-sm font-bold">
        Carregando dados do salão...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#faf7f0] flex items-center justify-center p-6">
        <div className="bg-white border border-red-200 rounded-3xl p-8 max-w-lg text-sm text-red-700 shadow-sm">
          <p className="font-bold mb-2">Nao foi possivel carregar a API do salão.</p>
          <p>{loadError}</p>
          <p className="text-xs text-[#8a7e64] mt-4">Inicie o backend com <code>npm run server</code> e mantenha o Vite em outra janela.</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginScreen 
        onLoginSuccess={handleLogin}
      />
    );
  }

  // Sidebar navigation options filtered by user role
  const isAdm = currentUser.role === "Administrador";
  const isWhatsAppOperator = isAdm || currentUser.role === "Recepção";

  const NAVIGATION_ITEMS = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "agenda", label: "Agenda Digital", icon: Calendar },
    { id: "pacientes", label: "Clientes & Contatos", icon: Users },
    { id: "avisos", label: "Avisos ao cliente", icon: BellRing },
    ...(isWhatsAppOperator ? [{ id: "whatsapp", label: "WhatsApp", icon: MessageCircle }] : []),
    { id: "profissionais", label: "Profissionais", icon: Briefcase },
    { id: "folgas", label: "Folgas / Bloqueios", icon: CalendarOff },
    { id: "metricas", label: "Métricas do Salão", icon: TrendingUp },
    ...(isAdm ? [
      { id: "usuarios", label: "Equipe / Usuários", icon: UserCheck },
      { id: "configuracoes", label: "Configurações", icon: Settings }
    ] : []),
    { id: "perfil", label: "Minha Conta", icon: User }
  ];

  const bookingPatient = bookingContext
    ? patients.find(patient => patient.id === bookingContext.patientId)
    : undefined;
  const bookingContact = bookingPatient ? findContactForPatient(bookingPatient) : undefined;

  return (
    <div className="min-h-screen bg-[#faf7f0] text-[#241f14] font-sans antialiased flex flex-col">
      
      {/* Topbar Banner */}
      <header className="sticky top-0 right-0 left-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#efe7d6] h-16 flex items-center justify-between px-4 sm:px-6 md:px-10 gap-3 md:gap-4 shrink-0 shadow-sm">
        
        {/* Mobile menu and Brand Logo */}
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 hover:bg-[#faf7f0] rounded-xl text-[#2b2410] md:hidden"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          
          <div className="flex items-center gap-2.5">
            <img src="/logo-icon.svg" alt="Lúmen" className="h-7 sm:h-9 w-auto shrink-0" />
            <div className="hidden sm:block">
              <span className="font-serif text-[#2b2410] text-xl font-medium leading-none block tracking-tight">
                Lúmen
              </span>
              <span className="text-[8px] uppercase tracking-[0.28em] text-[#B08C2C] font-semibold block mt-1">
                Espaço de Beleza
              </span>
            </div>
          </div>
        </div>

        {/* Search bar inside topbar (Requirement) */}
        <form onSubmit={handleGlobalSearchSubmit} className="hidden md:flex relative max-w-md flex-1">
          <Search className="w-4 h-4 text-[#a89a78] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por cliente, telefone, status da agenda..."
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-full pl-10 pr-4 py-2 text-xs outline-none focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] transition-all"
          />
        </form>

        {/* User Info with account control & profile */}
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => isWhatsAppOperator && setActiveView("whatsapp")}
            disabled={!isWhatsAppOperator}
            title={`WhatsApp: ${whatsAppStatus?.state === "connected" ? "conectado" : whatsAppStatus?.state === "connecting" ? "conectando" : whatsAppStatus?.state === "disconnected" ? "desconectado" : "indisponivel"}`}
            className={`h-9 px-2.5 flex items-center gap-2 border border-[#efe7d6] bg-white rounded-lg text-[10px] font-bold ${isWhatsAppOperator ? "hover:bg-[#faf7f0]" : "cursor-default"}`}
          >
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              whatsAppStatus?.state === "connected"
                ? "bg-green-600"
                : whatsAppStatus?.state === "connecting"
                  ? "bg-amber-500"
                  : whatsAppStatus?.state === "disconnected"
                    ? "bg-red-600"
                    : "bg-gray-400"
            }`} />
            <span className="hidden lg:inline">WhatsApp</span>
          </button>
          
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-[#241f14] leading-tight">{currentUser.name}</p>
            <p className="text-[9px] uppercase tracking-wider text-[#B08C2C] font-bold mt-0.5">
              ● {currentUser.role}
            </p>
          </div>

          <div className="h-4 w-[1px] bg-[#efe7d6] hidden sm:block"></div>

          {/* User Fast Navigation Trigger to Profile */}
          <button 
            onClick={() => setActiveView("perfil")}
            className="w-8 h-8 rounded-full bg-[#f6f0e4] border border-[#e3d6b8] flex items-center justify-center text-[#2b2410] hover:bg-[#2b2410] hover:text-white transition-all shadow-sm"
            title="Minha Conta"
          >
            <User className="w-4 h-4" />
          </button>

          {/* Sair (Logout) button */}
          <button 
            onClick={handleLogout}
            className="p-2 hover:bg-red-50 text-red-700 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-all border border-transparent hover:border-red-100"
            title="Desconectar do sistema"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden md:inline">Sair</span>
          </button>
        </div>

      </header>

      {bookingContext && bookingPatient && (
        <div className="z-30 bg-[#FFF8EE] border-b border-[#E8C7A8] px-6 md:px-10 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-start md:items-center gap-2 text-[#6B4B2D]">
            <Bell className="w-4 h-4 text-[#B08C2C] shrink-0 mt-0.5 md:mt-0" />
            <div className="hidden sm:block">
              <p className="font-bold">
                Cliente vinculada ao Cal.com: {bookingPatient.name}
              </p>
              <p className="text-[11px]">
                {bookingContext.intent === "return" ? "Agendar retorno" : "Novo agendamento"} - {bookingPatient.phone}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => openCalBookingArea(bookingPreferredProfessionalId)}
              className="px-3 py-2 bg-[#2b2410] text-white rounded-xl font-bold"
            >
              Ir para Agenda
            </button>
            <button
              type="button"
              onClick={() => {
                setBookingContext(undefined);
                setBookingPreferredProfessionalId("");
              }}
              className="px-3 py-2 bg-white border border-[#e3d6b8] text-[#2b2410] rounded-xl font-bold"
            >
              Limpar vinculo
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace layout */}
      <div className="flex flex-1 relative">
        
        {/* SIDEBAR NAVIGATION PANEL */}
        <aside className={`w-64 bg-white border-r border-[#efe7d6] p-4 shrink-0 flex flex-col justify-between absolute md:relative inset-y-0 left-0 transform md:transform-none transition-transform duration-300 z-30 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}>
          <div className="space-y-6">
            <span className="text-[9px] font-bold text-[#a89a78] uppercase tracking-widest block mb-1 px-3">
              Módulos de Gestão
            </span>

            <nav className="space-y-1.5">
              {NAVIGATION_ITEMS.map(item => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 rounded-2xl transition-all text-xs font-semibold flex items-center gap-3 ${
                      isActive
                        ? "bg-[#2b2410] text-white shadow-md"
                        : "text-[#241f14] hover:bg-[#f6f0e4] hover:text-[#2b2410]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div />
        </aside>

        {/* Main Content Area dynamically loaded */}
        <main className="flex-1 p-6 md:p-10 max-w-7xl w-full mx-auto overflow-y-auto space-y-8">
          
          {activeView === "dashboard" && (
            <DashboardView
              currentUser={currentUser}
              appointments={appointments}
              patients={patients}
              professionals={professionals}
              settings={settings}
              clinicalReminders={clinicalReminders}
              onNavigate={setActiveView}
              onOpenNewAppointment={() => {
                setBookingContext(undefined);
                openCalBookingArea();
              }}
              onOpenNewPatient={() => {
                setActiveView("pacientes");
                window.setTimeout(() => window.dispatchEvent(new CustomEvent("clinic:open-new-person")), 120);
              }}
              onSelectAppointment={handleSelectAppointmentFromDashboard}
              onConfirmAttendance={handleConfirmAttendance}
              onCreateClinicalReminder={handleCreateClinicalReminder}
              onUpdateClinicalReminder={handleUpdateClinicalReminder}
            />
          )}

          {activeView === "agenda" && (
            <ScheduleView
              appointments={appointments}
              patients={patients}
              contacts={contacts}
              professionals={professionals}
              eventTypes={eventTypes}
              currentUser={currentUser}
              settings={settings}
              onOpenNewPatient={() => {
                setActiveView("pacientes");
                window.setTimeout(() => window.dispatchEvent(new CustomEvent("clinic:open-new-person")), 120);
              }}
              bookingContext={bookingContext}
              bookingPatient={bookingPatient}
              bookingContact={bookingContact}
              preferredProfessionalId={bookingPreferredProfessionalId}
              onClearBookingContext={() => {
                setBookingContext(undefined);
                setBookingPreferredProfessionalId("");
              }}
              onSyncCalBooking={handleSyncCalBooking}
              onCreateAppointment={handleCreateAppointment}
              onViewAppointment={setSelectedAppointment}
              onCreatePatient={handleQuickCreatePatient}
              onCreateReminder={handleCreateClinicalReminder}
              onBackToDashboard={() => {
                setBookingContext(undefined);
                setBookingPreferredProfessionalId("");
                setActiveView("dashboard");
              }}
              onStartNewBooking={(professionalId) => {
                setBookingContext(undefined);
                openCalBookingArea(professionalId);
              }}
            />
          )}

          {activeView === "pacientes" && (
            <PeopleView
              patients={patients}
              contacts={contacts}
              appointments={appointments}
              professionals={professionals}
              onSavePerson={handleSavePerson}
              onUpdateContact={handleUpdateContact}
              onDeletePatient={handleDeletePatient}
              onOpenNewAppointmentForPatient={handleOpenNewAppointmentForPatient}
              onOpenReturnForPatient={handleOpenReturnForPatient}
              onCreateClinicalReminder={handleCreateClinicalReminder}
              clinicalReminders={clinicalReminders}
              onUpdateClinicalReminder={handleUpdateClinicalReminder}
              onImportClients={handleImportClients}
            />
          )}

          {activeView === "profissionais" && (
            <ProfessionalsView 
              currentUser={currentUser}
              professionals={professionals}
              onAddProfessional={handleAddProfessional}
              onUpdateProfessional={handleUpdateProfessional}
            />
          )}

          {activeView === "folgas" && (
            <TimeOffView
              currentUser={currentUser}
              professionals={professionals}
              timeOff={timeOff}
              onSaveTimeOff={handleSaveTimeOffEntry}
              onDeleteTimeOff={handleDeleteTimeOffEntry}
            />
          )}

          {activeView === "metricas" && (
            <MetricsView 
              currentUser={currentUser}
              appointments={appointments}
              patients={patients}
              professionals={professionals}
              settings={settings}
            />
          )}

          {activeView === "usuarios" && (
            <UserAdminView 
              currentUser={currentUser}
              users={users}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onUpdateUserPassword={handleUpdateUserPassword}
              onDeleteUser={handleDeleteUser}
            />
          )}

          {activeView === "avisos" && (
            <AvisosView
              appointments={appointments}
              professionals={professionals}
              settings={settings}
              onConfirmAttendance={handleConfirmAttendance}
              onToast={showToast}
            />
          )}

          {activeView === "whatsapp" && isWhatsAppOperator && (
            <WhatsAppView
              currentUser={currentUser}
              status={whatsAppStatus}
              onStatusChange={setWhatsAppStatus}
              onToast={showToast}
            />
          )}

          {activeView === "configuracoes" && (
            <SettingsView 
              currentUser={currentUser}
              settings={settings}
              onUpdateSettings={saveSettings}
            />
          )}

          {activeView === "perfil" && (
            <ProfileView 
              currentUser={currentUser}
              onUpdateMyPassword={handleUpdateMyPassword}
            />
          )}

        </main>

      </div>

      <AppointmentDetailsModal
        appointment={selectedAppointment}
        professionals={professionals}
        currentUser={currentUser}
        onClose={() => setSelectedAppointment(null)}
        onCancel={handleCancelAppointment}
        onConfirmAttendance={handleConfirmAttendance}
        onSaveNotes={handleSaveAppointmentNotes}
      />

      {toastMessage && (
        <div className="fixed right-5 bottom-5 z-50 bg-[#241f14] text-white px-5 py-3 rounded-2xl shadow-xl text-xs font-bold border border-white/10">
          {toastMessage}
        </div>
      )}

    </div>
  );
}
