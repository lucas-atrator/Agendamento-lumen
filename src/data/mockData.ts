import { Patient, Appointment, SystemUser, ClinicSettings, Professional, Contact, TimeOffEntry, ClinicalReminder } from "../types";
import { normalizePhone } from "../utils/phone";

// Dados de demonstracao. Clientes e telefones sao ficticios.

// Servicos e valores do biolink (lumen.evolvify.cloud). Duracao usada para bloquear a agenda.
export interface SalonService {
  name: string;
  minutes: number;
  price: string;
  hint: string;
  returnDays?: number; // sugestao de quando chamar de novo
}

export const SALON_SERVICE_CATALOG: SalonService[] = [
  { name: "Corte", minutes: 30, price: "R$ 60", hint: "Não inclui escova", returnDays: 45 },
  { name: "Escova", minutes: 45, price: "a partir de R$ 50", hint: "Varia pelo tamanho", returnDays: 7 },
  { name: "Selagem", minutes: 210, price: "R$ 200 a R$ 400", hint: "Alisamento premium · 3h a 4h", returnDays: 120 },
  { name: "Botox Capilar", minutes: 180, price: "R$ 150 a R$ 350", hint: "Redução de volume · 2h30 a 3h30", returnDays: 90 },
  { name: "Mechas", minutes: 270, price: "a partir de R$ 450", hint: "Loiro personalizado · 4h a 5h", returnDays: 90 },
  { name: "Morena Iluminada", minutes: 210, price: "a partir de R$ 400", hint: "Pontos de luz · 3h a 4h", returnDays: 120 },
  { name: "Coloração", minutes: 150, price: "R$ 70 a R$ 180", hint: "Com ou sem produto do salão", returnDays: 30 },
  { name: "Hidratação", minutes: 105, price: "R$ 90 a R$ 120", hint: "Madeishas / Tyrrel", returnDays: 15 },
  { name: "Nutrição", minutes: 135, price: "R$ 100 a R$ 130", hint: "Óleos e reposição lipídica", returnDays: 15 },
  { name: "Reconstrução", minutes: 165, price: "R$ 130 a R$ 150", hint: "SOS fios danificados", returnDays: 30 },
  { name: "Tratamento 3D", minutes: 150, price: "R$ 150 a R$ 180", hint: "Hidrata · nutre · reconstrói", returnDays: 30 },
  { name: "Cauterização", minutes: 135, price: "R$ 100 a R$ 120", hint: "Roffe ou Madeishas", returnDays: 30 }
];

export const SALON_SERVICES = SALON_SERVICE_CATALOG.map((service) => service.name);

export const INITIAL_PATIENTS: Patient[] = [
  {
    id: "pat-1",
    name: "Camila Ribeiro",
    phone: "(83) 98811-2233",
    birthdate: "1992-04-18",
    email: "camila.ribeiro@email.com",
    address: {
      cep: "58063-000",
      street: "Rua das Acácias",
      number: "120",
      neighborhood: "Valentina",
      city: "João Pessoa",
      state: "PB"
    },
    importantNotes: "Sensível a amônia: usar coloração sem amônia.",
    quickNotes: "Gosta de loiro mais frio. Prefere sábado de manhã.",
    absencesCount: 0,
    lastAppointmentDate: "2026-11-22",
    history: [
      { date: "2026-11-22", type: "Mechas", notes: "Mechas finas, tonalizante 10.1. Voltar em 3 meses.", status: "Atendido" },
      { date: "2026-09-10", type: "Hidratação", notes: "Hidratação Madeishas.", status: "Atendido" }
    ]
  },
  {
    id: "pat-2",
    name: "Juliana Andrade",
    phone: "(83) 99654-7788",
    birthdate: "1988-10-02",
    importantNotes: "Nenhuma observação relevante.",
    quickNotes: "Sempre pede lembrete no WhatsApp na véspera.",
    absencesCount: 1,
    lastAppointmentDate: "2026-11-05",
    history: [
      { date: "2026-11-05", type: "Selagem", notes: "Cabelo M, volume G. R$ 280.", status: "Atendido" },
      { date: "2026-08-14", type: "Corte", notes: "Não compareceu.", status: "Faltou" }
    ]
  },
  {
    id: "pat-3",
    name: "Patrícia Lima",
    phone: "(83) 98123-4567",
    birthdate: "1995-01-27",
    importantNotes: "Cabelo com química (progressiva há 2 meses).",
    quickNotes: "Prefere falar por mensagem.",
    absencesCount: 0,
    lastAppointmentDate: "2026-12-01",
    history: [
      { date: "2026-12-01", type: "Botox Capilar", notes: "Cabelo G, volume M.", status: "Atendido" }
    ]
  },
  {
    id: "pat-4",
    name: "Fernanda Costa",
    phone: "(83) 99777-1122",
    birthdate: "1979-06-09",
    importantNotes: "Couro cabeludo sensível.",
    quickNotes: "Costuma atrasar uns 10 minutos.",
    absencesCount: 2,
    lastAppointmentDate: "2026-10-18",
    history: [
      { date: "2026-10-18", type: "Coloração", notes: "Coloração com produto da cliente.", status: "Atendido" },
      { date: "2026-09-02", type: "Escova", notes: "Faltou sem avisar.", status: "Faltou" }
    ]
  },
  {
    id: "pat-5",
    name: "Beatriz Souza",
    phone: "(83) 98456-9900",
    birthdate: "2001-12-30",
    importantNotes: "Nenhuma observação relevante.",
    quickNotes: "Primeira vez no salão, veio pelo Instagram.",
    absencesCount: 0,
    lastAppointmentDate: "2026-12-10",
    history: [
      { date: "2026-12-10", type: "Corte", notes: "Corte em camadas.", status: "Atendido" }
    ]
  }
];

const WORK_DAYS = [2, 3, 4, 5, 6]; // terca a sabado

export const INITIAL_PROFESSIONALS: Professional[] = [
  {
    id: "prof-1",
    name: "Enilma",
    specialty: "Cabeleireira",
    phone: "(83) 99614-1570",
    email: "enilma@lumen.demo",
    color: "#B08C2C",
    active: true,
    workingHoursStart: "09:00",
    workingHoursEnd: "19:00",
    workingDays: WORK_DAYS,
    defaultDuration: 60,
    notes: "Fundadora do Lúmen."
  },
  {
    id: "prof-2",
    name: "Luciana",
    specialty: "Cabeleireira",
    phone: "(83) 99614-1570",
    email: "luciana@lumen.demo",
    color: "#2b2410",
    active: true,
    workingHoursStart: "09:00",
    workingHoursEnd: "19:00",
    workingDays: WORK_DAYS,
    defaultDuration: 60,
    notes: "Fundadora do Lúmen."
  }
];

// Um unico acesso, compartilhado pela Enilma e pela Luciana.
export const INITIAL_USERS: SystemUser[] = [
  { id: "usr-1", name: "Enilma e Luciana", email: "lumen@lumen.demo", role: "Administrador", active: true }
];

export const INITIAL_SETTINGS: ClinicSettings = {
  workingHoursStart: "09:00",
  workingHoursEnd: "19:00",
  workingDays: WORK_DAYS,
  defaultDuration: 60,
  gapDuration: 15,
  appointmentTypes: SALON_SERVICES,
  clinicName: "Lúmen Espaço de Beleza",
  clinicPhone: "(83) 99614-1570",
  clinicEmail: "contato@lumen.demo",
  clinicAddress: "Rua Joamir Severino dos Santos, 357 - Valentina, João Pessoa - PB",
  timezone: "America/Sao_Paulo",
  calAccountType: "individual"
};

export const INITIAL_CONTACTS: Contact[] = [
  {
    id: "ctc-1",
    name: "Camila Ribeiro",
    phone: "(83) 98811-2233",
    normalizedPhone: normalizePhone("(83) 98811-2233"),
    email: "camila.ribeiro@email.com",
    whatsappOptIn: true,
    patientId: "pat-1",
    professionalIds: ["prof-1"],
    tags: ["cliente", "whatsapp"],
    notes: "Contato vinculado automaticamente pela ficha da cliente.",
    source: "manual",
    createdAt: "2026-07-01T08:00:00.000Z",
    updatedAt: "2026-07-01T08:00:00.000Z"
  },
  {
    id: "ctc-2",
    name: "Contato do Instagram",
    phone: "(83) 98000-1234",
    normalizedPhone: normalizePhone("(83) 98000-1234"),
    whatsappOptIn: true,
    professionalIds: [],
    tags: ["novo contato"],
    notes: "Perguntou preço de selagem pelo WhatsApp.",
    source: "whatsapp",
    createdAt: "2026-07-01T09:00:00.000Z",
    updatedAt: "2026-07-01T09:00:00.000Z"
  }
];

export const INITIAL_TIME_OFF: TimeOffEntry[] = [];

// Datas em 2026-07 sao deslocadas para hoje/proximos dias pelo servidor em modo demo.
export const INITIAL_APPOINTMENTS: Appointment[] = [
  {
    id: "app-1",
    patientId: "pat-1",
    patientName: "Camila Ribeiro",
    patientPhone: "(83) 98811-2233",
    professionalId: "prof-1",
    date: "2026-07-01",
    time: "09:00",
    endTime: "09:30",
    duration: 30,
    type: "Corte",
    status: "Atendido",
    notes: "Só as pontas."
  },
  {
    id: "app-2",
    patientId: "pat-2",
    patientName: "Juliana Andrade",
    patientPhone: "(83) 99654-7788",
    professionalId: "prof-2",
    date: "2026-07-01",
    time: "09:00",
    endTime: "12:30",
    duration: 210,
    type: "Selagem",
    status: "Confirmado",
    notes: "Cabelo M, volume G."
  },
  {
    id: "app-3",
    patientId: "pat-3",
    patientName: "Patrícia Lima",
    patientPhone: "(83) 98123-4567",
    professionalId: "prof-1",
    date: "2026-07-01",
    time: "10:00",
    endTime: "12:00",
    duration: 120,
    type: "Nutrição",
    status: "Agendado",
    notes: "Aguardando confirmação pelo WhatsApp."
  },
  {
    id: "app-4",
    patientId: "pat-4",
    patientName: "Fernanda Costa",
    patientPhone: "(83) 99777-1122",
    professionalId: "prof-2",
    date: "2026-07-01",
    time: "14:00",
    endTime: "16:30",
    duration: 150,
    type: "Coloração",
    status: "Agendado",
    notes: "Coloração completa."
  },
  {
    id: "app-5",
    patientId: "pat-5",
    patientName: "Beatriz Souza",
    patientPhone: "(83) 98456-9900",
    professionalId: "prof-1",
    date: "2026-07-01",
    time: "15:00",
    endTime: "15:45",
    duration: 45,
    type: "Escova",
    status: "Confirmado",
    notes: "Escova modelada."
  },
  {
    id: "app-6",
    patientId: "pat-1",
    patientName: "Camila Ribeiro",
    patientPhone: "(83) 98811-2233",
    professionalId: "prof-1",
    date: "2026-07-02",
    time: "09:00",
    endTime: "13:30",
    duration: 270,
    type: "Mechas",
    status: "Agendado",
    notes: "Retoque das mechas."
  },
  {
    id: "app-7",
    patientId: "pat-3",
    patientName: "Patrícia Lima",
    patientPhone: "(83) 98123-4567",
    professionalId: "prof-2",
    date: "2026-07-02",
    time: "14:00",
    endTime: "16:00",
    duration: 120,
    type: "Hidratação",
    status: "Agendado",
    notes: ""
  }
];

// Lembretes de retorno de exemplo. Datas relativas a hoje para a demonstracao sempre ter algo "para hoje".
const daysFromToday = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const reminder = (id: string, title: string, description: string, due: number, patientId: string, professionalId: string, priority: ClinicalReminder["priority"] = "Media"): ClinicalReminder => ({
  id, title, description, priority, status: "Aberto", dueDate: daysFromToday(due), patientId, professionalId,
  createdBy: "usr-1", createdAt: "2026-11-01T12:00:00.000Z", updatedAt: "2026-11-01T12:00:00.000Z"
});

export const INITIAL_REMINDERS: ClinicalReminder[] = [
  reminder("rem-1", "Retocar raiz da coloração", "Fez coloração há um mês. Oferecer retoque da raiz.", -2, "pat-4", "prof-2", "Alta"),
  reminder("rem-2", "Oferecer manutenção da selagem", "Selagem feita em novembro. Boa hora para oferecer hidratação de manutenção.", 0, "pat-2", "prof-1"),
  reminder("rem-3", "Chamar para tonalizar as mechas", "Mechas finas com tonalizante 10.1. Ela gosta de loiro frio.", 3, "pat-1", "prof-1"),
  reminder("rem-4", "Oferecer botox capilar de novo", "Botox feito no início de dezembro. Dura uns 3 meses.", 75, "pat-3", "prof-2"),
  reminder("rem-5", "Chamar para aparar o corte", "Corte em camadas. Primeira vez no salão, veio pelo Instagram.", 40, "pat-5", "prof-1", "Baixa")
];
