import React, { useEffect, useMemo, useState } from "react";
import {
  Patient,
  Appointment,
  PatientAddress,
  Contact,
  Professional,
  ClinicalReminder
} from "../types";
import { normalizePhone } from "../utils/phone";
import { lookupCep } from "../services/cep";
import { appointmentTypeChipClass } from "../utils/appointmentType";
import {
  Users,
  Search,
  UserPlus,
  Phone,
  AlertTriangle,
  Sparkles,
  Plus,
  Info,
  ClipboardList,
  Trash2,
  MapPin,
  Loader2,
  Pencil,
  Bell,
  ContactRound,
  Link2,
  MessageCircle
} from "lucide-react";

const formatCpf = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
};

const formatCep = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.replace(/(\d{5})(\d)/, "$1-$2");
};

const formatDateAndCompleteTime = (dateStr: string, timeStr: string, endTimeStr?: string) => {
  const parts = dateStr.split("-");
  const formattedDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
  return `${formattedDate}, ${timeStr}–${endTimeStr || timeStr}`;
};

const normalizeSearchText = (value?: string) => {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
};

const INSURANCE_OPTIONS = [
  "Pix",
  "Dinheiro",
  "Cartão de débito",
  "Cartão de crédito"
];

interface PersonRow {
  id: string;
  kind: "patient" | "contact";
  patient?: Patient;
  contact?: Contact;
  name: string;
  phone: string;
  normalizedPhone: string;
}

interface PeopleViewProps {
  patients: Patient[];
  contacts: Contact[];
  appointments: Appointment[];
  professionals: Professional[];
  onSavePerson: (patient: Patient, contact: Contact | null) => Promise<void>;
  onUpdateContact: (contact: Contact) => void;
  onDeletePatient: (patientId: string) => void;
  onOpenNewAppointmentForPatient: (patientId: string) => void;
  onOpenReturnForPatient: (patientId: string) => void;
  onCreateClinicalReminder: (reminder: Omit<ClinicalReminder, "id" | "status" | "createdBy" | "createdAt" | "updatedAt" | "completedAt">) => Promise<void>;
}

type PersonModalMode = "new" | "edit" | "convert";

export const PeopleView: React.FC<PeopleViewProps> = ({
  patients,
  contacts,
  appointments,
  professionals,
  onSavePerson,
  onUpdateContact,
  onDeletePatient,
  onOpenNewAppointmentForPatient,
  onOpenReturnForPatient,
  onCreateClinicalReminder
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);

  const [showPersonModal, setShowPersonModal] = useState(false);
  const [personModalMode, setPersonModalMode] = useState<PersonModalMode>("new");
  const [personModalPatientId, setPersonModalPatientId] = useState<string | null>(null);
  const [personModalContact, setPersonModalContact] = useState<Contact | null>(null);
  const [savingPerson, setSavingPerson] = useState(false);

  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formBirth, setFormBirth] = useState("");
  const [formCpf, setFormCpf] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formInsurance, setFormInsurance] = useState("");
  const [formImportant, setFormImportant] = useState("");
  const [formQuick, setFormQuick] = useState("");
  const [formAbsencesCount, setFormAbsencesCount] = useState(0);

  const [formCep, setFormCep] = useState("");
  const [formStreet, setFormStreet] = useState("");
  const [formNumber, setFormNumber] = useState("");
  const [formComplement, setFormComplement] = useState("");
  const [formNeighborhood, setFormNeighborhood] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formState, setFormState] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState("");

  const [formProfessionalIds, setFormProfessionalIds] = useState<string[]>([]);
  const [formTags, setFormTags] = useState("");
  const [formWhatsappOptIn, setFormWhatsappOptIn] = useState(true);

  const [showContactModal, setShowContactModal] = useState(false);
  const [contactModalContact, setContactModalContact] = useState<Contact | null>(null);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactTags, setContactTags] = useState("");
  const [contactNotes, setContactNotes] = useState("");
  const [contactWhatsappOptIn, setContactWhatsappOptIn] = useState(true);
  const [contactProfessionalIds, setContactProfessionalIds] = useState<string[]>([]);

  const [deleteConfirmState, setDeleteConfirmState] = useState<{
    patientId: string;
    patientName: string;
  } | null>(null);

  const activeProfessionals = useMemo(() => professionals.filter(p => p.active), [professionals]);
  const professionalsById = useMemo(() => {
    const map = new Map<string, Professional>();
    professionals.forEach(p => map.set(p.id, p));
    return map;
  }, [professionals]);

  const rows = useMemo<PersonRow[]>(() => {
    const list: PersonRow[] = [];
    const usedContactIds = new Set<string>();

    patients.forEach(patient => {
      const patientPhone = patient.normalizedPhone || normalizePhone(patient.phone);
      const contact = contacts.find(c =>
        (c.patientId && c.patientId === patient.id) ||
        (c.normalizedPhone && c.normalizedPhone === patientPhone)
      );
      if (contact) usedContactIds.add(contact.id);
      list.push({
        id: patient.id,
        kind: "patient",
        patient,
        contact,
        name: patient.name,
        phone: patient.phone,
        normalizedPhone: patientPhone
      });
    });

    contacts.forEach(contact => {
      if (usedContactIds.has(contact.id)) return;
      if (contact.patientId && patients.some(p => p.id === contact.patientId)) return;
      list.push({
        id: contact.id,
        kind: "contact",
        contact,
        name: contact.name,
        phone: contact.phone,
        normalizedPhone: contact.normalizedPhone || normalizePhone(contact.phone)
      });
    });

    return list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [patients, contacts]);

  const selectedRow = rows.find(row => row.id === selectedPersonId) || null;
  const selectedPatient = selectedRow?.kind === "patient" ? selectedRow.patient || null : null;
  const selectedContact = selectedRow?.contact || null;

  const filteredRows = rows.filter(row => {
    const term = normalizeSearchText(searchQuery);
    if (!term) return true;
    const digitTerm = normalizePhone(searchQuery);
    const linkedPatient = row.patient;
    const searchableText = normalizeSearchText([
      row.name,
      row.contact?.email || "",
      linkedPatient?.email || "",
      row.contact?.notes || ""
    ].join(" "));
    const searchablePhone = normalizePhone(`${row.phone} ${row.normalizedPhone}`);
    return searchableText.includes(term) || Boolean(digitTerm && searchablePhone.includes(digitTerm));
  });

  useEffect(() => {
    const handler = () => openNewPersonModal();
    window.addEventListener("clinic:open-new-person", handler);
    return () => window.removeEventListener("clinic:open-new-person", handler);
  });

  const resetAddressFields = () => {
    setFormCep("");
    setFormStreet("");
    setFormNumber("");
    setFormComplement("");
    setFormNeighborhood("");
    setFormCity("");
    setFormState("");
    setCepError("");
  };

  const resetForm = () => {
    setFormName("");
    setFormPhone("");
    setFormBirth("");
    setFormCpf("");
    setFormEmail("");
    setFormInsurance("");
    resetAddressFields();
    setFormImportant("");
    setFormQuick("");
    setFormAbsencesCount(0);
    setFormProfessionalIds([]);
    setFormTags("");
    setFormWhatsappOptIn(true);
    setPersonModalPatientId(null);
    setPersonModalContact(null);
  };

  const openNewPersonModal = () => {
    resetForm();
    setPersonModalMode("new");
    setShowPersonModal(true);
  };

  const openEditPersonModal = (patient: Patient, contact: Contact | null) => {
    setFormName(patient.name);
    setFormPhone(patient.phone);
    setFormBirth(patient.birthdate || "");
    setFormCpf(patient.cpf || "");
    setFormEmail(patient.email || "");
    setFormInsurance(patient.insurance || "");
    setFormCep(patient.address?.cep || "");
    setFormStreet(patient.address?.street || "");
    setFormNumber(patient.address?.number || "");
    setFormComplement(patient.address?.complement || "");
    setFormNeighborhood(patient.address?.neighborhood || "");
    setFormCity(patient.address?.city || "");
    setFormState(patient.address?.state || "");
    setCepError("");
    setFormImportant(patient.importantNotes || "");
    setFormQuick(patient.quickNotes || "");
    setFormAbsencesCount(patient.absencesCount || 0);
    setFormProfessionalIds(contact?.professionalIds || []);
    setFormTags(contact?.tags.join(", ") || "");
    setFormWhatsappOptIn(contact ? contact.whatsappOptIn : true);
    setPersonModalPatientId(patient.id);
    setPersonModalContact(contact);
    setPersonModalMode("edit");
    setShowPersonModal(true);
  };

  const openConvertContactModal = (contact: Contact) => {
    setFormName(contact.name);
    setFormPhone(contact.phone);
    setFormBirth("");
    setFormCpf("");
    setFormEmail(contact.email || "");
    setFormInsurance("");
    resetAddressFields();
    setFormImportant("");
    setFormQuick("");
    setFormAbsencesCount(0);
    setFormProfessionalIds(contact.professionalIds || []);
    setFormTags(contact.tags.join(", "));
    setFormWhatsappOptIn(contact.whatsappOptIn);
    setPersonModalPatientId(null);
    setPersonModalContact(contact);
    setPersonModalMode("convert");
    setShowPersonModal(true);
  };

  const openEditContactModal = (contact: Contact) => {
    setContactModalContact(contact);
    setContactName(contact.name);
    setContactPhone(contact.phone);
    setContactEmail(contact.email || "");
    setContactTags(contact.tags.join(", "));
    setContactNotes(contact.notes);
    setContactWhatsappOptIn(contact.whatsappOptIn);
    setContactProfessionalIds(contact.professionalIds || []);
    setShowContactModal(true);
  };

  const handleCepBlur = async () => {
    const digits = formCep.replace(/\D/g, "");
    if (digits.length !== 8) return;

    setCepLoading(true);
    setCepError("");
    const result = await lookupCep(digits);
    setCepLoading(false);

    if (result.error) {
      setCepError(result.error);
      return;
    }

    setFormStreet(result.address.street);
    setFormNeighborhood(result.address.neighborhood);
    setFormCity(result.address.city);
    setFormState(result.address.state);
  };

  const toggleFormProfessional = (professionalId: string) => {
    setFormProfessionalIds(current =>
      current.includes(professionalId)
        ? current.filter(id => id !== professionalId)
        : [...current, professionalId]
    );
  };

  const toggleContactProfessional = (professionalId: string) => {
    setContactProfessionalIds(current =>
      current.includes(professionalId)
        ? current.filter(id => id !== professionalId)
        : [...current, professionalId]
    );
  };

  const handleSavePerson = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formName || !formPhone) {
      alert("Por favor, preencha o nome e telefone.");
      return;
    }

    const now = new Date().toISOString();
    const hasAddress = formCep || formStreet || formNumber || formNeighborhood || formCity || formState;
    const address: PatientAddress | undefined = hasAddress
      ? {
          cep: formCep,
          street: formStreet,
          number: formNumber,
          complement: formComplement || undefined,
          neighborhood: formNeighborhood,
          city: formCity,
          state: formState
        }
      : undefined;

    const existingPatient = personModalPatientId
      ? patients.find(p => p.id === personModalPatientId)
      : undefined;

    const patient: Patient = {
      id: existingPatient?.id || `pat-${Date.now()}`,
      name: formName,
      phone: formPhone,
      normalizedPhone: normalizePhone(formPhone),
      birthdate: formBirth || existingPatient?.birthdate || undefined,
      cpf: formCpf || existingPatient?.cpf || undefined,
      email: formEmail || existingPatient?.email || undefined,
      insurance: formInsurance || undefined,
      address,
      importantNotes: formImportant,
      quickNotes: formQuick,
      absencesCount: Math.max(0, formAbsencesCount),
      lastAppointmentDate: existingPatient?.lastAppointmentDate,
      history: existingPatient?.history || []
    };

    const tags = formTags.split(",").map(tag => tag.trim()).filter(Boolean);
    const contact: Contact = personModalContact
      ? {
          ...personModalContact,
          name: formName,
          phone: formPhone,
          normalizedPhone: normalizePhone(formPhone),
          email: formEmail || undefined,
          whatsappOptIn: formWhatsappOptIn,
          patientId: patient.id,
          professionalIds: formProfessionalIds,
          tags,
          updatedAt: now
        }
      : {
          id: `ctc-${Date.now()}`,
          name: formName,
          phone: formPhone,
          normalizedPhone: normalizePhone(formPhone),
          email: formEmail || undefined,
          whatsappOptIn: formWhatsappOptIn,
          patientId: patient.id,
          professionalIds: formProfessionalIds,
          tags,
          notes: "",
          source: "manual",
          createdAt: now,
          updatedAt: now
        };

    setSavingPerson(true);
    try {
      await onSavePerson(patient, contact);
      setShowPersonModal(false);
      resetForm();
      setSelectedPersonId(patient.id);
      alert(
        personModalMode === "edit"
          ? "Ficha atualizada com sucesso!"
          : personModalMode === "convert"
            ? "Ficha de cliente criada e contato vinculado!"
            : "Cliente cadastrada com sucesso!"
      );
    } catch (error) {
      alert(error instanceof Error ? error.message : "Nao foi possivel salvar.");
    } finally {
      setSavingPerson(false);
    }
  };

  const handleSaveContact = (event: React.FormEvent) => {
    event.preventDefault();
    if (!contactModalContact) return;
    if (!contactName || !contactPhone) {
      alert("Por favor, preencha o nome e telefone do contato.");
      return;
    }

    onUpdateContact({
      ...contactModalContact,
      name: contactName,
      phone: contactPhone,
      normalizedPhone: normalizePhone(contactPhone),
      email: contactEmail || undefined,
      whatsappOptIn: contactWhatsappOptIn,
      professionalIds: contactProfessionalIds,
      tags: contactTags.split(",").map(tag => tag.trim()).filter(Boolean),
      notes: contactNotes,
      updatedAt: new Date().toISOString()
    });
    setShowContactModal(false);
  };

  const handleCreateReminderForSelectedPatient = async () => {
    if (!selectedPatient) return;
    const title = window.prompt(`Titulo do lembrete para ${selectedPatient.name}`);
    if (!title) return;
    const description = window.prompt("Descricao do lembrete (opcional)") || "";
    try {
      await onCreateClinicalReminder({
        title,
        description,
        priority: "Media",
        patientId: selectedPatient.id
      });
    } catch (error) {
      alert(error instanceof Error ? error.message : "Nao foi possivel criar o lembrete.");
    }
  };

  const patientAppointments = selectedPatient
    ? appointments.filter(a => a.patientId === selectedPatient.id)
    : [];

  return (
    <div className="space-y-6 animate-fade-in">

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold text-[#B08C2C] uppercase tracking-widest block mb-1">
            Cadastro Unificado
          </span>
          <h1 className="text-3xl font-serif italic text-[#2b2410] font-semibold">Clientes & Contatos</h1>
          <p className="text-xs text-[#8a7e64] mt-1">
            {patients.length} fichas de clientes e {rows.length - patients.length} contatos sem ficha.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#a89a78] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por nome ou telefone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-[#efe7d6] rounded-2xl pl-11 pr-4 py-2.5 text-xs outline-none focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] transition-all"
            />
          </div>

          <button
            onClick={openNewPersonModal}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#2b2410] text-white rounded-full text-xs font-semibold shadow-md hover:bg-[#1a160b] active:scale-95 transition-all"
          >
            <UserPlus className="w-4 h-4" />
            <span>Novo Cadastro</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        <div className="lg:col-span-5 bg-white rounded-[32px] border border-[#efe7d6] p-5 space-y-3 shadow-sm flex flex-col">
          <h3 className="font-serif text-lg text-[#241f14] px-2">Pessoas</h3>

          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-2 flex-1">
            {filteredRows.length === 0 ? (
              <div className="text-center py-16 text-[#a89a78] italic text-xs">
                Nenhum cadastro corresponde aos termos buscados.
              </div>
            ) : (
              filteredRows.map(row => {
                const isSelected = selectedPersonId === row.id;
                const patient = row.patient;
                const contact = row.contact;

                return (
                  <div
                    key={row.id}
                    onClick={() => setSelectedPersonId(row.id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? "bg-[#f6f0e4] border-[#2b2410] shadow-sm"
                        : "bg-[#fffdf8] border-[#f6f0e4] hover:border-[#e3d6b8]"
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-sm text-[#241f14] truncate">{row.name}</h4>
                        <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wide border ${
                          row.kind === "patient"
                            ? "bg-green-50 text-green-800 border-green-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}>
                          {row.kind === "patient" ? "Cliente" : "Contato"}
                        </span>
                        {patient && patient.absencesCount >= 2 && (
                          <span className="bg-[#FBEBEB] text-[#802B2B] text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wide border border-red-150 flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {patient.absencesCount} Faltas
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#8a7e64] flex items-center gap-1.5">
                        <span>{row.phone}</span>
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {patient?.insurance && (
                          <span className="bg-[#E6EEF4] text-[#2C4A63] border border-[#C9DCEC] px-2 py-0.5 rounded-full text-[9px] font-bold">
                            {patient.insurance}
                          </span>
                        )}
                        {(contact?.professionalIds || []).map(professionalId => (
                          <span key={professionalId} className="bg-[#FFF5EF] text-[#9A5A43] border border-[#F0D5C8] px-2 py-0.5 rounded-full text-[9px] font-bold">
                            {professionalsById.get(professionalId)?.name.split(" ").slice(-1)[0] || "?"}
                          </span>
                        ))}
                        {(contact?.tags || []).slice(0, 2).map(tag => (
                          <span key={tag} className="bg-[#f6f0e4] text-[#2b2410] px-2 py-0.5 rounded-full text-[9px] font-bold uppercase">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {row.kind === "patient" ? (
                        <Users className="w-4 h-4 text-[#2b2410]" />
                      ) : (
                        <ContactRound className="w-4 h-4 text-[#B08C2C]" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          {selectedRow && selectedPatient ? (
            <div className="bg-white rounded-[32px] border border-[#efe7d6] shadow-sm p-6 space-y-5 animate-fade-in">
              <div className="border-b border-[#faf7f0] pb-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[9px] uppercase text-[#B08C2C] font-bold tracking-widest">Ficha da Cliente / Histórico</span>
                  <h3 className="font-serif text-2xl text-[#241f14]">{selectedPatient.name}</h3>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(selectedContact?.professionalIds || []).length > 0 ? (
                      (selectedContact?.professionalIds || []).map(professionalId => (
                        <span key={professionalId} className="bg-[#FFF5EF] text-[#9A5A43] border border-[#F0D5C8] px-2 py-0.5 rounded-full text-[9px] font-bold">
                          {professionalsById.get(professionalId)?.name || professionalId}
                        </span>
                      ))
                    ) : (
                      <span className="bg-[#f6f0e4] text-[#8a7e64] px-2 py-0.5 rounded-full text-[9px] font-bold">Sem profissional vinculada</span>
                    )}
                    {(selectedContact?.tags || []).map(tag => (
                      <span key={tag} className="bg-[#f6f0e4] text-[#2b2410] px-2 py-0.5 rounded-full text-[9px] font-bold uppercase">{tag}</span>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => openEditPersonModal(selectedPatient, selectedContact)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-xl text-[10px] font-bold hover:bg-[#faf7f0] active:scale-95 transition-all"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#B08C2C]" />
                  Editar
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-[#fffdf8] p-4 rounded-2xl border border-[#f6f0e4] text-xs">
                <div>
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">Telefone Principal</p>
                  <p className="font-semibold text-sm mt-0.5 flex items-center gap-1 text-[#2b2410]">
                    <Phone className="w-3.5 h-3.5 text-[#B08C2C]" /> {selectedPatient.phone}
                  </p>
                  {selectedContact && (
                    <p className="text-[10px] text-[#8a7e64] mt-1 flex items-center gap-1">
                      <MessageCircle className="w-3 h-3" />
                      {selectedContact.whatsappOptIn ? "Pode receber WhatsApp" : "Nao autorizado para WhatsApp"}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">Data de Nascimento</p>
                  <p className="font-semibold text-sm mt-0.5">
                    {selectedPatient.birthdate ? selectedPatient.birthdate : "Nao informada"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">CPF</p>
                  <p className="font-semibold text-sm mt-0.5">
                    {selectedPatient.cpf || "Nao informado"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">Pagamento preferido</p>
                  <span className={`inline-block mt-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                    selectedPatient.insurance && selectedPatient.insurance !== "Particular"
                      ? "bg-[#E6EEF4] text-[#2C4A63] border border-[#C9DCEC]"
                      : "bg-[#f6f0e4] text-[#2b2410] border border-[#E4D9C0]"
                  }`}>
                    {selectedPatient.insurance || "Nao informado"}
                  </span>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">E-mail</p>
                  <p className="font-semibold text-sm mt-0.5 truncate">
                    {selectedPatient.email || "Nao informado"}
                  </p>
                </div>
                <div className="col-span-2 pt-2 border-t border-[#efe7d6]/40">
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#B08C2C]" /> Endereco
                  </p>
                  <p className="font-semibold text-sm mt-0.5 text-[#241f14]">
                    {selectedPatient.address
                      ? `${selectedPatient.address.street}, ${selectedPatient.address.number}${selectedPatient.address.complement ? ` - ${selectedPatient.address.complement}` : ""} - ${selectedPatient.address.neighborhood}, ${selectedPatient.address.city}/${selectedPatient.address.state} - CEP ${selectedPatient.address.cep}`
                      : "Nao informado"}
                  </p>
                </div>
                <div className="col-span-2 pt-2 border-t border-[#efe7d6]/40">
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">Preferencias & Observacoes Rapidas</p>
                  <p className="mt-1 text-[#8a7e64] leading-relaxed italic text-[11px]">
                    "{selectedPatient.quickNotes || "Nenhuma preferencia anotada pela recepcao."}"
                  </p>
                </div>
              </div>

              {selectedPatient.importantNotes && (
                <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl text-xs space-y-1.5 shadow-sm">
                  <h5 className="font-bold text-amber-900 flex items-center gap-1.5 text-sm">
                    <Info className="w-4 h-4 text-[#B08C2C]" /> Informacoes Clinicas Criticas:
                  </h5>
                  <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                    "{selectedPatient.importantNotes}"
                  </p>
                </div>
              )}

              <div className="p-4 bg-white border border-[#efe7d6] rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-[#241f14]">Absenteismo Recorrente</p>
                  <p className="text-[#8a7e64] text-[11px] mt-0.5">Faltas nao justificadas registradas pelo sistema.</p>
                </div>
                <span className={`text-sm font-bold px-3 py-1 rounded-full ${
                  selectedPatient.absencesCount >= 2
                    ? "bg-red-100 text-red-800"
                    : "bg-green-100 text-green-800"
                }`}>
                  {selectedPatient.absencesCount} {selectedPatient.absencesCount === 1 ? "falta" : "faltas"}
                </span>
              </div>

              <div className="space-y-3">
                <h4 className="font-serif text-lg text-[#2b2410] flex items-center gap-1.5 border-b border-[#faf7f0] pb-2">
                  <ClipboardList className="w-4 h-4 text-[#B08C2C]" />
                  Historico de Atendimentos
                </h4>

                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-2">
                  {patientAppointments.length === 0 ? (
                    <p className="text-xs text-[#a89a78] italic text-center py-6">Nenhum atendimento registrado.</p>
                  ) : (
                    patientAppointments.map(app => (
                      <div key={app.id} className="p-3 bg-[#fffdf8] border border-[#f6f0e4] rounded-xl text-xs flex justify-between items-center gap-3">
                        <div>
                          <p className="font-bold text-[#241f14]">{formatDateAndCompleteTime(app.date, app.time, app.endTime)}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${appointmentTypeChipClass(app.type)}`}>
                              {app.type}
                            </span>
                            <span className="text-[10px] text-[#8a7e64] uppercase font-bold">{app.status}</span>
                          </div>
                          {app.notes && <p className="text-[10px] text-[#a89a78] mt-1 italic">"{app.notes}"</p>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-[#faf7f0]">
                <div className="flex gap-2.5">
                  <button
                    onClick={() => onOpenNewAppointmentForPatient(selectedPatient.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#2b2410] text-white rounded-xl text-xs font-bold hover:bg-[#1a160b] active:scale-95 transition-all shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Novo Agendamento</span>
                  </button>
                  <button
                    onClick={() => onOpenReturnForPatient(selectedPatient.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-xl text-xs font-bold hover:bg-[#faf7f0] active:scale-95 transition-all"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#B08C2C]" />
                    <span>Agendar de novo</span>
                  </button>
                </div>

                <button
                  onClick={handleCreateReminderForSelectedPatient}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-xl text-xs font-bold hover:bg-[#faf7f0] active:scale-95 transition-all"
                >
                  <Bell className="w-3.5 h-3.5 text-[#B08C2C]" />
                  <span>Novo Lembrete Clinico</span>
                </button>

                <button
                  onClick={() => setDeleteConfirmState({
                    patientId: selectedPatient.id,
                    patientName: selectedPatient.name
                  })}
                  className="w-full mt-1 py-2 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-[10px] font-bold transition-all text-center flex items-center justify-center gap-1 border border-red-100"
                >
                  <Trash2 className="w-3 h-3" /> Excluir Ficha da Cliente
                </button>
              </div>
            </div>
          ) : selectedRow && selectedRow.kind === "contact" && selectedRow.contact ? (
            <div className="bg-white rounded-[32px] border border-[#efe7d6] shadow-sm p-6 space-y-5 animate-fade-in">
              <div className="border-b border-[#faf7f0] pb-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[9px] uppercase text-[#B08C2C] font-bold tracking-widest">Contato sem ficha clinica</span>
                  <h3 className="font-serif text-2xl text-[#241f14]">{selectedRow.contact.name}</h3>
                </div>
                <button
                  onClick={() => openEditContactModal(selectedRow.contact!)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 bg-white text-[#2b2410] border border-[#e3d6b8] rounded-xl text-[10px] font-bold hover:bg-[#faf7f0] active:scale-95 transition-all"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#B08C2C]" />
                  Editar Contato
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-[#fffdf8] p-4 rounded-2xl border border-[#f6f0e4] text-xs">
                <div>
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">Telefone / WhatsApp</p>
                  <p className="font-semibold text-sm mt-0.5 flex items-center gap-1 text-[#2b2410]">
                    <Phone className="w-3.5 h-3.5 text-[#B08C2C]" /> {selectedRow.contact.phone}
                  </p>
                  <p className="text-[10px] text-[#8a7e64] mt-1 flex items-center gap-1">
                    <MessageCircle className="w-3 h-3" />
                    {selectedRow.contact.whatsappOptIn ? "Pode receber mensagens" : "Nao autorizado"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">E-mail</p>
                  <p className="font-semibold text-sm mt-0.5 truncate">
                    {selectedRow.contact.email || "Nao informado"}
                  </p>
                </div>
                <div className="col-span-2 pt-2 border-t border-[#efe7d6]/40">
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">Profissionais vinculadas</p>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {(selectedRow.contact.professionalIds || []).length > 0 ? (
                      (selectedRow.contact.professionalIds || []).map(professionalId => (
                        <span key={professionalId} className="bg-[#FFF5EF] text-[#9A5A43] border border-[#F0D5C8] px-2 py-0.5 rounded-full text-[9px] font-bold">
                          {professionalsById.get(professionalId)?.name || professionalId}
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-[#a89a78] font-bold">Nenhuma vinculacao</span>
                    )}
                  </div>
                </div>
                <div className="col-span-2">
                  <p className="text-[10px] uppercase text-[#a89a78] font-bold">Tags</p>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {selectedRow.contact.tags.length > 0 ? (
                      selectedRow.contact.tags.map(tag => (
                        <span key={tag} className="bg-[#f6f0e4] text-[#2b2410] px-2 py-0.5 rounded-full text-[9px] font-bold uppercase">{tag}</span>
                      ))
                    ) : (
                      <span className="text-[10px] text-[#a89a78] font-bold">Nenhuma tag</span>
                    )}
                  </div>
                </div>
                {selectedRow.contact.notes && (
                  <div className="col-span-2 pt-2 border-t border-[#efe7d6]/40">
                    <p className="text-[10px] uppercase text-[#a89a78] font-bold">Observacoes</p>
                    <p className="mt-1 text-[#8a7e64] leading-relaxed italic text-[11px]">"{selectedRow.contact.notes}"</p>
                  </div>
                )}
              </div>

              <button
                onClick={() => openConvertContactModal(selectedRow.contact!)}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#2b2410] text-white rounded-xl text-xs font-bold hover:bg-[#1a160b] active:scale-95 transition-all shadow-sm"
              >
                <UserPlus className="w-4 h-4" />
                <span>Criar Ficha de Cliente deste Contato</span>
              </button>
            </div>
          ) : (
            <div className="bg-[#faf7f0] border-2 border-dashed border-[#e3d6b8] rounded-[32px] p-12 text-center text-[#a89a78] italic text-xs h-full flex flex-col justify-center">
              <Users className="w-8 h-8 mx-auto text-[#e3d6b8] mb-3" />
              Selecione uma pessoa na lista para visualizar a ficha clinica, contatos vinculados e historico de atendimentos.
            </div>
          )}
        </div>

      </div>

      {showPersonModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] border border-[#efe7d6] shadow-2xl w-full max-w-lg p-8 space-y-6 animate-scale-up max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center border-b border-[#faf7f0] pb-4">
              <h3 className="font-serif text-2xl text-[#2b2410] italic font-semibold">
                {personModalMode === "edit"
                  ? "Editar Cadastro"
                  : personModalMode === "convert"
                    ? "Criar Ficha de Cliente"
                    : "Novo Cadastro"}
              </h3>
              <button
                onClick={() => { setShowPersonModal(false); resetForm(); }}
                disabled={savingPerson}
                className="text-xs text-[#a89a78] hover:text-[#2b2410] font-bold"
              >
                Voltar
              </button>
            </div>

            <form onSubmit={handleSavePerson} className="space-y-4">

              <div>
                <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Maria das Dores Silva"
                  className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                    Telefone / WhatsApp *
                  </label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="Ex: (83) 98765-4321"
                    className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="cliente@email.com"
                    className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                    Data de Nascimento
                  </label>
                  <input
                    type="date"
                    value={formBirth}
                    onChange={(e) => setFormBirth(e.target.value)}
                    className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                    CPF
                  </label>
                  <input
                    type="text"
                    value={formCpf}
                    onChange={(e) => setFormCpf(formatCpf(e.target.value))}
                    placeholder="000.000.000-00"
                    inputMode="numeric"
                    maxLength={14}
                    className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                  Pagamento preferido
                </label>
                <select
                  value={formInsurance}
                  onChange={(e) => setFormInsurance(e.target.value)}
                  className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                >
                  <option value="">Nao informado</option>
                  {INSURANCE_OPTIONS.map(insurance => (
                    <option key={insurance} value={insurance}>{insurance}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-3 p-4 bg-[#fffdf8] border border-[#f6f0e4] rounded-2xl">
                <p className="text-[11px] font-bold text-[#2b2410] uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#B08C2C]" />
                  Endereco (busca automatica pelo CEP)
                </p>

                <div>
                  <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                    CEP
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={formCep}
                      onChange={(e) => setFormCep(formatCep(e.target.value))}
                      onBlur={handleCepBlur}
                      placeholder="00000-000"
                      inputMode="numeric"
                      maxLength={9}
                      className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    />
                    {cepLoading && (
                      <Loader2 className="w-4 h-4 text-[#a89a78] absolute right-4 top-1/2 -translate-y-1/2 animate-spin" />
                    )}
                  </div>
                  {cepError && <p className="text-[10px] text-red-600 mt-1 font-semibold">{cepError}</p>}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                      Rua / Logradouro
                    </label>
                    <input
                      type="text"
                      value={formStreet}
                      onChange={(e) => setFormStreet(e.target.value)}
                      placeholder="Preenchido automaticamente pelo CEP"
                      className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                      Numero
                    </label>
                    <input
                      type="text"
                      value={formNumber}
                      onChange={(e) => setFormNumber(e.target.value)}
                      placeholder="Ex: 123"
                      className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                      Complemento
                    </label>
                    <input
                      type="text"
                      value={formComplement}
                      onChange={(e) => setFormComplement(e.target.value)}
                      placeholder="Apto, bloco, etc (opcional)"
                      className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                      Bairro
                    </label>
                    <input
                      type="text"
                      value={formNeighborhood}
                      onChange={(e) => setFormNeighborhood(e.target.value)}
                      placeholder="Preenchido automaticamente pelo CEP"
                      className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                      Cidade
                    </label>
                    <input
                      type="text"
                      value={formCity}
                      onChange={(e) => setFormCity(e.target.value)}
                      placeholder="Preenchido automaticamente pelo CEP"
                      className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                      UF
                    </label>
                    <input
                      type="text"
                      value={formState}
                      onChange={(e) => setFormState(e.target.value.toUpperCase().slice(0, 2))}
                      placeholder="Ex: PB"
                      maxLength={2}
                      className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-4 space-y-3">
                <p className="text-[10px] uppercase tracking-wider font-extrabold text-[#8a7e64] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#B08C2C]" />
                  Vincular à profissional
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeProfessionals.map(professional => (
                    <label key={professional.id} className="inline-flex items-center gap-2 bg-white border border-[#efe7d6] rounded-xl px-3 py-2 text-xs font-bold text-[#2b2410] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formProfessionalIds.includes(professional.id)}
                        onChange={() => toggleFormProfessional(professional.id)}
                      />
                      {professional.name}
                    </label>
                  ))}
                  {activeProfessionals.length === 0 && (
                    <span className="text-xs text-[#a89a78]">Nenhuma profissional ativa cadastrada.</span>
                  )}
                </div>

                <input
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="Tags separadas por virgula (ex: cliente, whatsapp)"
                  className="w-full bg-white border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                />

                <label className="flex items-center gap-2 text-xs font-bold text-[#2b2410]">
                  <input
                    type="checkbox"
                    checked={formWhatsappOptIn}
                    onChange={(e) => setFormWhatsappOptIn(e.target.checked)}
                  />
                  Autorizado para mensagens no WhatsApp
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                  Informacoes Clinicas Importantes / Alergias
                </label>
                <textarea
                  value={formImportant}
                  onChange={(e) => setFormImportant(e.target.value)}
                  placeholder="Hipertensao, Diabetes, Alergias alimentares ou a medicamentos (Dipirona, etc)..."
                  rows={2}
                  className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-xs leading-relaxed focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                  Observacoes Rapidas de Comportamento
                </label>
                <textarea
                  value={formQuick}
                  onChange={(e) => setFormQuick(e.target.value)}
                  placeholder="Ex: Prefere atendimento pela manha, so confirma pelo WhatsApp..."
                  rows={2}
                  className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-xs leading-relaxed focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                />
              </div>

              {personModalMode === "edit" && (
                <div>
                  <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">
                    Faltas nao justificadas
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formAbsencesCount}
                    onChange={(e) => setFormAbsencesCount(Number(e.target.value || 0))}
                    className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
                  />
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowPersonModal(false); resetForm(); }}
                  disabled={savingPerson}
                  className="flex-1 px-4 py-3 border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-semibold hover:bg-[#faf7f0] transition-all disabled:opacity-50"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  disabled={savingPerson}
                  className="flex-1 px-4 py-3 bg-[#2b2410] text-white rounded-2xl text-xs font-bold hover:bg-[#1a160b] shadow-md transition-all disabled:opacity-50"
                >
                  {savingPerson ? "Salvando..." : personModalMode === "edit" ? "Salvar alteracoes" : "Salvar cadastro"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {showContactModal && contactModalContact && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#efe7d6] w-full max-w-lg p-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-[#faf7f0] pb-4">
              <h2 className="text-2xl font-serif italic text-[#2b2410]">Editar Contato</h2>
              <button onClick={() => setShowContactModal(false)} className="text-xs text-[#8a7e64] font-bold">Fechar</button>
            </div>
            <form onSubmit={handleSaveContact} className="space-y-4">
              <input value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="Nome" className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" required />
              <input value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} placeholder="Telefone / WhatsApp" className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" required />
              <input value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} placeholder="E-mail opcional" type="email" className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" />
              <input value={contactTags} onChange={(event) => setContactTags(event.target.value)} placeholder="Tags separadas por virgula" className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" />
              <div className="bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 space-y-3">
                <p className="text-[10px] uppercase tracking-wider font-extrabold text-[#8a7e64]">Vincular à profissional</p>
                <div className="flex flex-wrap gap-2">
                  {activeProfessionals.map(professional => (
                    <label key={professional.id} className="inline-flex items-center gap-2 bg-white border border-[#efe7d6] rounded-xl px-3 py-2 text-xs font-bold text-[#2b2410] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={contactProfessionalIds.includes(professional.id)}
                        onChange={() => toggleContactProfessional(professional.id)}
                      />
                      {professional.name}
                    </label>
                  ))}
                </div>
              </div>
              <textarea value={contactNotes} onChange={(event) => setContactNotes(event.target.value)} placeholder="Observacoes" rows={3} className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-sm" />
              <label className="flex items-center gap-2 text-xs font-bold text-[#2b2410]">
                <input type="checkbox" checked={contactWhatsappOptIn} onChange={(event) => setContactWhatsappOptIn(event.target.checked)} />
                Autorizado para mensagens no WhatsApp
              </label>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setShowContactModal(false)} className="px-5 py-3 border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-bold">Cancelar</button>
                <button type="submit" className="px-6 py-3 bg-[#2b2410] text-white rounded-2xl text-xs font-bold">Salvar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteConfirmState && (
        <div className="fixed inset-0 bg-[#241f14]/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] border border-[#efe7d6] shadow-2xl w-full max-w-md p-8 space-y-6 animate-scale-up">

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-600 border border-red-100">
                <AlertTriangle className="w-6 h-6 text-[#B08C2C]" />
              </div>
              <div>
                <h4 className="font-serif text-lg text-[#241f14] font-semibold leading-tight">
                  Excluir Cliente Definitivamente?
                </h4>
                <p className="text-[10px] text-red-600 uppercase tracking-wider font-bold mt-0.5">Acao Irreversivel</p>
              </div>
            </div>

            <p className="text-xs text-[#8a7e64] leading-relaxed">
              Tem certeza de que deseja EXCLUIR a ficha cadastral de <strong>{deleteConfirmState.patientName}</strong>? Esta acao apagara permanentemente todo o historico e cancelara qualquer consulta futura registrada.
            </p>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmState(null)}
                className="flex-1 px-4 py-3 border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-semibold hover:bg-[#faf7f0] transition-all"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePatient(deleteConfirmState.patientId);
                  setSelectedPersonId(null);
                  setDeleteConfirmState(null);
                }}
                className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-2xl text-xs font-bold shadow-md transition-all"
              >
                Excluir Cadastro
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
