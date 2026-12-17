import React from "react";
import { BellRing } from "lucide-react";
import { ReminderDraft, ReminderUnit, formatLongDate, reminderDueDate } from "../utils/reminders";

// "Lembrar daqui a X dias/semanas/meses" ou "numa data" — ela escolhe.

interface ReminderPickerProps {
  value: ReminderDraft;
  onChange: (value: ReminderDraft) => void;
  baseDate: string; // a contagem parte desta data (dia do atendimento)
  suggestionLabel?: string;
  notePlaceholder?: string;
  alwaysOn?: boolean;
  compact?: boolean;
}

const PRESETS: { amount: number; unit: ReminderUnit; label: string }[] = [
  { amount: 15, unit: "dias", label: "15 dias" },
  { amount: 30, unit: "dias", label: "30 dias" },
  { amount: 2, unit: "meses", label: "2 meses" },
  { amount: 3, unit: "meses", label: "3 meses" },
  { amount: 4, unit: "meses", label: "4 meses" },
  { amount: 6, unit: "meses", label: "6 meses" }
];

export const ReminderPicker: React.FC<ReminderPickerProps> = ({
  value, onChange, baseDate, suggestionLabel, notePlaceholder, alwaysOn, compact
}) => {
  const enabled = alwaysOn || value.enabled;
  const set = (patch: Partial<ReminderDraft>) => onChange({ ...value, ...patch });
  const due = enabled ? reminderDueDate(value, baseDate) : "";
  const inputClass = "bg-white border border-[#efe7d6] rounded-xl px-2.5 py-2 text-sm outline-none focus:border-[#2b2410]";

  return (
    <div className={`rounded-2xl border ${enabled ? "border-[#B08C2C]/50 bg-[#fffaf0]" : "border-[#efe7d6] bg-white"} p-3 space-y-3`}>
      {!alwaysOn && (
        <label className="flex items-start gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={value.enabled}
            onChange={e => set({ enabled: e.target.checked })}
            className="mt-0.5 w-4 h-4 accent-[#B08C2C]"
          />
          <span>
            <span className="flex items-center gap-1.5 text-sm font-bold text-[#241f14]">
              <BellRing className="w-3.5 h-3.5 text-[#B08C2C]" /> Lembrar desta cliente
            </span>
            <span className="block text-[11px] text-[#8a7e64] leading-snug">
              Para chamar de novo ou oferecer o serviço outra vez.
            </span>
          </span>
        </label>
      )}

      {enabled && (
        <>
          <div className="flex gap-1 bg-[#f6f0e4] p-1 rounded-xl text-[11px] font-bold">
            {(["intervalo", "data"] as const).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => set({ mode })}
                className={`flex-1 py-1.5 rounded-lg ${value.mode === mode ? "bg-white text-[#2b2410] shadow-sm" : "text-[#8a7e64]"}`}
              >
                {mode === "intervalo" ? "Daqui a…" : "Numa data"}
              </button>
            ))}
          </div>

          {value.mode === "intervalo" ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={value.amount || ""}
                  onChange={e => set({ amount: Number(e.target.value) })}
                  className={`${inputClass} w-16 text-center font-bold`}
                />
                <select value={value.unit} onChange={e => set({ unit: e.target.value as ReminderUnit })} className={`${inputClass} flex-1`}>
                  <option value="dias">dias</option>
                  <option value="semanas">semanas</option>
                  <option value="meses">meses</option>
                  <option value="anos">anos</option>
                </select>
              </div>
              <div className={`flex flex-wrap gap-1.5 ${compact ? "" : ""}`}>
                {PRESETS.map(p => {
                  const active = value.amount === p.amount && value.unit === p.unit;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => set({ amount: p.amount, unit: p.unit })}
                      className={`px-2 py-1 rounded-full text-[10px] font-bold border ${active ? "bg-[#B08C2C] text-white border-[#B08C2C]" : "bg-white text-[#2b2410] border-[#e3d6b8] hover:border-[#B08C2C]"}`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              {suggestionLabel && <p className="text-[10px] text-[#8a7e64]">{suggestionLabel}</p>}
            </div>
          ) : (
            <input
              type="date"
              value={value.date}
              min={baseDate}
              onChange={e => set({ date: e.target.value })}
              className={`${inputClass} w-full`}
            />
          )}

          <textarea
            value={value.note}
            onChange={e => set({ note: e.target.value })}
            rows={2}
            placeholder={notePlaceholder || "O que lembrar? Ex.: oferecer botox de novo"}
            className={`${inputClass} w-full text-xs resize-none`}
          />

          <p className="text-[11px] font-semibold text-[#2b2410] flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-[#B08C2C]" />
            {due ? <>Aparece no painel: {formatLongDate(due)}</> : "Escolha a data"}
          </p>
        </>
      )}
    </div>
  );
};
