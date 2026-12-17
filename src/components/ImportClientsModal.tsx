import React, { useMemo, useRef, useState } from "react";
import { BellRing, Download, FileSpreadsheet, LoaderCircle, Upload, X } from "lucide-react";
import { Patient } from "../types";
import { SALON_SERVICE_CATALOG } from "../data/mockData";
import { normalizePhone } from "../utils/phone";
import { addInterval, daysUntil, todayISO } from "../utils/reminders";
import type { NewReminderInput } from "./DemoBookingCalendar";

// Importa clientes de uma planilha (CSV do Excel / Google Planilhas).
// Uma linha por atendimento: as linhas da mesma cliente (mesmo telefone) viram o historico dela.

interface ImportClientsModalProps {
  patients: Patient[];
  onClose: () => void;
  onImport: (patients: Patient[], reminders: NewReminderInput[]) => Promise<void>;
}

type Field = "name" | "phone" | "date" | "service" | "professional" | "notes" | "birthdate" | "email" | "important" | "status" | "price";

// Ordem importa: "data de nascimento" precisa casar antes de "data".
const HEADER_ALIASES: [Field, string[]][] = [
  ["birthdate", ["data de nascimento", "nascimento", "aniversario", "data nascimento", "dt nascimento"]],
  ["name", ["nome", "cliente", "nome da cliente", "nome do cliente", "nome completo"]],
  ["phone", ["telefone", "whatsapp", "celular", "fone", "contato", "tel"]],
  ["date", ["data", "data do atendimento", "data atendimento", "dia", "data do servico"]],
  ["service", ["servico", "procedimento", "servicos", "tratamento", "o que fez"]],
  ["professional", ["profissional", "atendente", "cabeleireira", "quem atendeu"]],
  ["notes", ["observacoes", "observacao", "obs", "anotacoes", "detalhes"]],
  ["email", ["email", "e-mail"]],
  ["important", ["atencao", "alergia", "alergias", "importante", "observacao importante"]],
  ["status", ["status", "situacao"]],
  ["price", ["valor", "preco", "total"]]
];

const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export const parseCsv = (text: string): string[][] => {
  const firstLine = text.split(/\r?\n/)[0] || "";
  const delimiter = [";", "\t", ","].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some(c => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some(c => c.trim())) rows.push(row);
  return rows;
};

export const parseDate = (value: string): string => {
  const v = value.trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return "";
};

const readFileText = async (file: File) => {
  const buffer = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  // CSV salvo pelo Excel em "ANSI" vem em windows-1252: acentos quebram em UTF-8.
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(buffer) : utf8.replace(/^﻿/, "");
};

const TEMPLATE = [
  "Nome;Telefone;Data;Serviço;Profissional;Observações;Nascimento;E-mail",
  "Ana Paula Silva;(83) 99999-0001;10/09/2026;Botox Capilar;Enilma;Cabelo M, volume G;15/03/1990;ana@email.com",
  "Ana Paula Silva;(83) 99999-0001;02/12/2026;Hidratação;Luciana;Madeishas;;",
  "Carla Mendes;(83) 99999-0002;20/11/2026;Coloração;Enilma;Tom 6.0 sem amônia;;"
].join("\r\n");

interface Preview {
  patients: Patient[];
  created: number;
  updated: number;
  visits: number;
  skipped: string[];
  reminders: NewReminderInput[];
  remindersSkippedOld: number;
}

export const ImportClientsModal: React.FC<ImportClientsModalProps> = ({ patients, onClose, onImport }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [error, setError] = useState("");
  const [withReminders, setWithReminders] = useState(true);
  const [saving, setSaving] = useState(false);

  const downloadTemplate = () => {
    const blob = new Blob(["﻿" + TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-clientes-lumen.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = async (file?: File) => {
    setError("");
    setRows([]);
    if (!file) return;
    setFileName(file.name);
    if (/\.(xlsx|xls|numbers)$/i.test(file.name)) {
      setError('Esse arquivo é do Excel. No Excel, use "Arquivo > Salvar como > CSV" e envie o .csv aqui.');
      return;
    }
    const parsed = parseCsv(await readFileText(file));
    if (parsed.length < 2) { setError("A planilha está vazia ou sem cabeçalho."); return; }
    setRows(parsed);
  };

  const columns = useMemo(() => {
    const map: Partial<Record<Field, number>> = {};
    if (!rows.length) return map;
    rows[0].forEach((header, index) => {
      const h = norm(header);
      const found = HEADER_ALIASES.find(([field, aliases]) => map[field] === undefined && aliases.includes(h));
      if (found) map[found[0]] = index;
    });
    return map;
  }, [rows]);

  const preview = useMemo<Preview | null>(() => {
    if (rows.length < 2 || columns.name === undefined) return null;
    const get = (row: string[], field: Field) => (columns[field] === undefined ? "" : (row[columns[field]!] || "").trim());
    const byKey = new Map<string, Patient>();
    const existingByPhone = new Map<string, Patient>(patients.map(p => [p.normalizedPhone || normalizePhone(p.phone), p]));
    const existingByName = new Map<string, Patient>(patients.map(p => [norm(p.name), p]));
    const skipped: string[] = [];
    let visits = 0;

    rows.slice(1).forEach((row, i) => {
      const name = get(row, "name");
      const phone = get(row, "phone");
      if (!name) { skipped.push(`Linha ${i + 2}: sem nome`); return; }
      const phoneKey = phone ? normalizePhone(phone) : "";
      const key = phoneKey || `nome:${norm(name)}`;
      let patient = byKey.get(key);
      if (!patient) {
        const existing = (phoneKey && existingByPhone.get(phoneKey)) || existingByName.get(norm(name));
        patient = existing
          ? { ...existing, history: [...existing.history] }
          : { id: `pat-imp-${Date.now()}-${byKey.size}`, name, phone, importantNotes: "", quickNotes: "", absencesCount: 0, history: [] };
        byKey.set(key, patient);
      }
      if (!patient.phone && phone) patient.phone = phone;
      if (!patient.email && get(row, "email")) patient.email = get(row, "email");
      const birth = parseDate(get(row, "birthdate"));
      if (!patient.birthdate && birth) patient.birthdate = birth;
      const important = get(row, "important");
      if (important && !patient.importantNotes.includes(important)) patient.importantNotes = [patient.importantNotes, important].filter(Boolean).join(" · ");

      const date = parseDate(get(row, "date"));
      const service = get(row, "service");
      if (date && service) {
        const duplicate = patient.history.some(h => h.date === date && norm(h.type) === norm(service));
        if (!duplicate) {
          const statusRaw = norm(get(row, "status"));
          const status = statusRaw.startsWith("falt") ? "Faltou" : statusRaw.startsWith("cancel") ? "Cancelado" : "Atendido";
          const notes = [get(row, "notes"), get(row, "price") && `Valor: ${get(row, "price")}`].filter(Boolean).join(" · ");
          patient.history.push({ date, type: service, notes, status, professional: get(row, "professional") || undefined });
          visits++;
        }
      } else if (get(row, "date") && !date) {
        skipped.push(`Linha ${i + 2}: data "${get(row, "date")}" não reconhecida`);
      }
    });

    const list = Array.from(byKey.values()).map(p => {
      const history = [...p.history].sort((a, b) => b.date.localeCompare(a.date));
      const last = history.find(h => h.status === "Atendido");
      return {
        ...p,
        normalizedPhone: normalizePhone(p.phone),
        history,
        lastAppointmentDate: [p.lastAppointmentDate || "", last?.date || ""].sort().pop() || undefined
      };
    });

    const reminders: NewReminderInput[] = [];
    let remindersSkippedOld = 0;
    for (const p of list) {
      const last = p.history.find(h => h.status === "Atendido");
      const svc = last && SALON_SERVICE_CATALOG.find(s => norm(s.name) === norm(last.type));
      if (!last || !svc?.returnDays) continue;
      const due = addInterval(last.date, svc.returnDays, "dias");
      if (daysUntil(due) < -60) { remindersSkippedOld++; continue; }
      reminders.push({
        title: `Oferecer ${svc.name.toLowerCase()} de novo`,
        description: `Importado da planilha. Último serviço: ${last.type} em ${last.date.split("-").reverse().join("/")}.`,
        priority: "Media",
        dueDate: due < todayISO() ? todayISO() : due,
        patientId: p.id
      });
    }

    const existingIds = new Set(patients.map(p => p.id));
    return {
      patients: list,
      created: list.filter(p => !existingIds.has(p.id)).length,
      updated: list.filter(p => existingIds.has(p.id)).length,
      visits,
      skipped,
      reminders,
      remindersSkippedOld
    };
  }, [rows, columns, patients]);

  const confirm = async () => {
    if (!preview) return;
    setSaving(true);
    try {
      await onImport(preview.patients, withReminders ? preview.reminders : []);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível importar.");
    } finally {
      setSaving(false);
    }
  };

  const recognized = Object.keys(columns).length;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-[32px] border border-[#efe7d6] shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5">
        <div className="flex justify-between items-start gap-4 border-b border-[#faf7f0] pb-4">
          <div>
            <h3 className="font-serif text-2xl text-[#2b2410] italic font-semibold">Importar clientes</h3>
            <p className="text-xs text-[#8a7e64] mt-1">Traga sua lista com o histórico do que cada cliente já fez.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#faf7f0]"><X className="w-4 h-4" /></button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#fffdf8] border border-[#efe7d6] rounded-2xl p-4 space-y-2">
            <p className="font-bold text-[#241f14]">1. Monte a planilha</p>
            <p className="text-[#8a7e64] leading-relaxed">
              Uma linha para cada atendimento. As linhas com o mesmo telefone viram o histórico da mesma cliente.
              Só o <strong>nome</strong> é obrigatório.
            </p>
            <button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#e3d6b8] rounded-xl font-bold text-[#2b2410] hover:border-[#B08C2C]">
              <Download className="w-3.5 h-3.5 text-[#B08C2C]" /> Baixar modelo
            </button>
          </div>
          <div className="bg-[#fffdf8] border border-[#efe7d6] rounded-2xl p-4 space-y-2">
            <p className="font-bold text-[#241f14]">2. Envie o arquivo</p>
            <p className="text-[#8a7e64] leading-relaxed">Arquivo .csv (no Excel ou Google Planilhas: salvar/baixar como CSV).</p>
            <input ref={fileRef} type="file" accept=".csv,.txt,.xlsx,.xls" className="hidden" onChange={e => void onFile(e.target.files?.[0])} />
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#2b2410] text-white rounded-xl font-bold hover:bg-[#1a160b]">
              <Upload className="w-3.5 h-3.5" /> Escolher arquivo
            </button>
            {fileName && <p className="text-[11px] text-[#2b2410] flex items-center gap-1"><FileSpreadsheet className="w-3.5 h-3.5" /> {fileName}</p>}
          </div>
        </div>

        <p className="text-[11px] text-[#8a7e64]">
          Colunas que o sistema entende: Nome, Telefone, Data, Serviço, Profissional, Observações, Nascimento, E-mail, Valor, Atenção (alergias), Status.
        </p>

        {error && <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>}

        {rows.length > 0 && columns.name === undefined && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
            Não achei a coluna <strong>Nome</strong>. Cabeçalho lido: {rows[0].join(" | ")}
          </p>
        )}

        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-[#f6f0e4] rounded-2xl p-3"><p className="text-2xl font-bold text-[#2b2410]">{preview.created}</p><p className="text-[10px] font-bold uppercase text-[#8a7e64]">novas clientes</p></div>
              <div className="bg-[#f6f0e4] rounded-2xl p-3"><p className="text-2xl font-bold text-[#2b2410]">{preview.updated}</p><p className="text-[10px] font-bold uppercase text-[#8a7e64]">já cadastradas</p></div>
              <div className="bg-[#f6f0e4] rounded-2xl p-3"><p className="text-2xl font-bold text-[#2b2410]">{preview.visits}</p><p className="text-[10px] font-bold uppercase text-[#8a7e64]">atendimentos</p></div>
            </div>
            <p className="text-[11px] text-[#8a7e64]">{recognized} colunas reconhecidas. Clientes que já existem (mesmo telefone ou nome) só ganham o histórico novo, nada é apagado.</p>

            <div className="border border-[#efe7d6] rounded-2xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[#faf7f0] text-[10px] uppercase text-[#8a7e64]">
                  <tr><th className="text-left p-2.5">Cliente</th><th className="text-left p-2.5 hidden sm:table-cell">Telefone</th><th className="text-left p-2.5">Último serviço</th><th className="p-2.5">Visitas</th></tr>
                </thead>
                <tbody>
                  {preview.patients.slice(0, 8).map(p => (
                    <tr key={p.id} className="border-t border-[#f6f0e4]">
                      <td className="p-2.5 font-semibold text-[#241f14]">{p.name}</td>
                      <td className="p-2.5 text-[#8a7e64] hidden sm:table-cell">{p.phone || "—"}</td>
                      <td className="p-2.5 text-[#8a7e64]">{p.history[0] ? `${p.history[0].type} · ${p.history[0].date.split("-").reverse().join("/")}` : "—"}</td>
                      <td className="p-2.5 text-center font-bold">{p.history.filter(h => h.status === "Atendido").length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.patients.length > 8 && <p className="text-[11px] text-center text-[#8a7e64] py-2 bg-[#fffdf8]">e mais {preview.patients.length - 8} clientes</p>}
            </div>

            <label className="flex items-start gap-2 p-3 rounded-2xl border border-[#B08C2C]/40 bg-[#fffaf0] cursor-pointer">
              <input type="checkbox" checked={withReminders} onChange={e => setWithReminders(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#B08C2C]" />
              <span className="text-xs">
                <span className="font-bold text-[#241f14] flex items-center gap-1.5"><BellRing className="w-3.5 h-3.5 text-[#B08C2C]" /> Criar lembretes de retorno ({preview.reminders.length})</span>
                <span className="block text-[#8a7e64] mt-0.5 leading-relaxed">
                  Pelo último serviço de cada cliente (ex.: botox → 3 meses depois). Quem já passou do prazo aparece para hoje.
                  {preview.remindersSkippedOld > 0 && ` ${preview.remindersSkippedOld} clientes sumidas há mais tempo ficam de fora.`}
                </span>
              </span>
            </label>

            {preview.skipped.length > 0 && (
              <details className="text-[11px] text-[#8a7e64]">
                <summary className="cursor-pointer font-bold">{preview.skipped.length} linhas com problema</summary>
                <ul className="mt-1 space-y-0.5">{preview.skipped.slice(0, 20).map(s => <li key={s}>{s}</li>)}</ul>
              </details>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2 border-t border-[#faf7f0]">
          <button type="button" onClick={onClose} className="px-5 py-3 border border-[#e3d6b8] text-[#2b2410] rounded-2xl text-xs font-bold">Cancelar</button>
          <button
            type="button"
            disabled={!preview || preview.patients.length === 0 || saving}
            onClick={() => void confirm()}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#2b2410] text-white rounded-2xl text-xs font-bold disabled:opacity-40"
          >
            {saving && <LoaderCircle className="w-4 h-4 animate-spin" />}
            Importar {preview ? `${preview.patients.length} clientes` : ""}
          </button>
        </div>
      </div>
    </div>
  );
};
