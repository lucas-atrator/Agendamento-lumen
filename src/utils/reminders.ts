// Lembretes de retorno: "lembrar daqui X dias/semanas/meses" ou numa data escolhida.

export type ReminderUnit = "dias" | "semanas" | "meses" | "anos";

export interface ReminderDraft {
  enabled: boolean;
  mode: "intervalo" | "data";
  amount: number;
  unit: ReminderUnit;
  date: string; // YYYY-MM-DD, usado quando mode = "data"
  note: string;
}

export const emptyReminderDraft = (amount = 30, unit: ReminderUnit = "dias"): ReminderDraft => ({
  enabled: false,
  mode: "intervalo",
  amount,
  unit,
  date: "",
  note: ""
});

export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const parseISODate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export const todayISO = () => toISODate(new Date());

export const addInterval = (baseISO: string, amount: number, unit: ReminderUnit) => {
  const d = parseISODate(baseISO || todayISO());
  const n = Math.max(0, Math.round(amount || 0));
  if (unit === "dias") d.setDate(d.getDate() + n);
  if (unit === "semanas") d.setDate(d.getDate() + n * 7);
  if (unit === "meses") d.setMonth(d.getMonth() + n);
  if (unit === "anos") d.setFullYear(d.getFullYear() + n);
  return toISODate(d);
};

export const reminderDueDate = (draft: ReminderDraft, baseISO: string) =>
  draft.mode === "data" ? draft.date : addInterval(baseISO, draft.amount, draft.unit);

// Sugestao de retorno por servico (em dias). Ela pode mudar na hora.
export const suggestedReturn = (days?: number): { amount: number; unit: ReminderUnit } => {
  if (!days) return { amount: 30, unit: "dias" };
  if (days % 30 === 0) return { amount: days / 30, unit: "meses" };
  if (days % 7 === 0) return { amount: days / 7, unit: "semanas" };
  return { amount: days, unit: "dias" };
};

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export const formatLongDate = (iso: string) => {
  if (!iso) return "";
  const d = parseISODate(iso);
  return `${WEEKDAYS[d.getDay()]}, ${iso.split("-").reverse().join("/")}`;
};

export const daysUntil = (iso: string) => {
  const today = parseISODate(todayISO());
  return Math.round((parseISODate(iso).getTime() - today.getTime()) / 86400000);
};

export const dueBadge = (iso?: string): { label: string; className: string } => {
  if (!iso) return { label: "Sem data", className: "bg-[#f6f0e4] text-[#8a7e64]" };
  const diff = daysUntil(iso);
  if (diff < 0) return { label: `Atrasado ${-diff} ${-diff === 1 ? "dia" : "dias"}`, className: "bg-red-50 text-red-700 border border-red-200" };
  if (diff === 0) return { label: "Hoje", className: "bg-amber-100 text-amber-900 border border-amber-300" };
  if (diff === 1) return { label: "Amanhã", className: "bg-amber-50 text-amber-800 border border-amber-200" };
  if (diff <= 7) return { label: `Em ${diff} dias`, className: "bg-amber-50 text-amber-800 border border-amber-200" };
  return { label: `Em ${diff} dias`, className: "bg-green-50 text-green-800 border border-green-200" };
};

export const whatsappLink = (phone: string, text: string) => {
  let digits = (phone || "").replace(/\D/g, "");
  if (digits && !digits.startsWith("55")) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};
