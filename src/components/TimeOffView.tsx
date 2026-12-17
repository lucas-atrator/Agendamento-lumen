import React, { useMemo, useState } from "react";
import { Professional, SystemUser, TimeOffEntry } from "../types";
import { CalendarOff, Plus, Trash2 } from "lucide-react";

interface TimeOffViewProps {
  currentUser: SystemUser;
  professionals: Professional[];
  timeOff: TimeOffEntry[];
  onSaveTimeOff: (entry: Omit<TimeOffEntry, "id" | "source"> | TimeOffEntry) => void | Promise<void>;
  onDeleteTimeOff: (entry: TimeOffEntry) => void;
}

export const TimeOffView: React.FC<TimeOffViewProps> = ({
  currentUser,
  professionals,
  timeOff,
  onSaveTimeOff,
  onDeleteTimeOff
}) => {
  const visibleProfessionals = useMemo(() => {
    const activeProfessionals = professionals.filter(professional => professional.active);
    if (currentUser.role !== "Profissional") return activeProfessionals;
    const own = activeProfessionals.find(professional => professional.email === currentUser.email);
    return own ? [own] : [];
  }, [currentUser, professionals]);

  const [professionalId, setProfessionalId] = useState(visibleProfessionals[0]?.id || "");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState<TimeOffEntry["reason"]>("vacation");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const allActive = useMemo(() => professionals.filter(professional => professional.active), [professionals]);
  const forAll = professionalId === "all";
  const targets = forAll ? allActive : visibleProfessionals.filter(professional => professional.id === professionalId);
  const selectedProfessional = targets[0];
  const isCalReady = (professional: Professional) => Boolean(
    professional.calAccountType === "individual"
      ? professional.calApiKeyEnvVar
      : professional.calUserId && (professional.calTeamId || professional.calOrgId)
  );
  const calReady = targets.length > 0 && targets.every(isCalReady);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");
    if (!professionalId || !start || !end) return;
    if (!calReady) {
      setFormError(forAll
        ? "Cal.com não conectado para alguma das profissionais. Confira em Profissionais."
        : "Cal.com não conectado para folgas desta profissional.");
      return;
    }
    const startDate = new Date(start);
    const endDate = new Date(end);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setFormError("Informe início e fim válidos.");
      return;
    }
    if (endDate.getTime() <= startDate.getTime()) {
      setFormError("O fim da folga precisa ser depois do início.");
      return;
    }
    for (const target of targets) {
      await onSaveTimeOff({
        professionalId: target.id,
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        reason,
        notes
      });
    }
    setStart("");
    setEnd("");
    setNotes("");
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <span className="text-[10px] font-extrabold text-[#B08C2C] uppercase tracking-widest block mb-1">
          Disponibilidade Cal.com
        </span>
        <h1 className="text-3xl font-serif italic text-[#2b2410] font-semibold">Folgas / Bloqueios</h1>
        <p className="text-xs text-[#8a7e64] mt-1">Bloqueios criados aqui são enviados ao Out-of-Office do Cal.com quando a profissional está conectada.</p>
      </div>

      {selectedProfessional && !calReady && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-xs leading-relaxed">
          <strong>Cal.com nao conectado para folgas:</strong> no modo individual, informe em Profissionais a variavel de ambiente da API key da profissional. Em Team/Org, preencha Cal User ID + Cal Team ID ou Cal Org ID antes de criar bloqueios reais.
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-[#efe7d6] rounded-3xl p-6 shadow-sm grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
        <div>
          <label className="block text-[10px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">Profissional</label>
          <select value={professionalId} onChange={(e) => setProfessionalId(e.target.value)} className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-3 py-3 text-xs font-bold">
            {visibleProfessionals.map(professional => (
              <option key={professional.id} value={professional.id}>{professional.name}</option>
            ))}
            {allActive.length > 1 && <option value="all">As duas profissionais</option>}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">Início</label>
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-3 py-3 text-xs" required />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">Fim</label>
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-3 py-3 text-xs" required />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-[#8a7e64] uppercase tracking-wider mb-1">Motivo</label>
          <select value={reason} onChange={(e) => setReason(e.target.value as TimeOffEntry["reason"])} className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-3 py-3 text-xs">
            <option value="vacation">Folga/Férias</option>
            <option value="sick">Saúde</option>
            <option value="travel">Viagem</option>
            <option value="public_holiday">Feriado</option>
            <option value="unspecified">Outro</option>
          </select>
        </div>
        <button type="submit" disabled={!calReady} className="bg-[#2b2410] hover:bg-[#484833] disabled:bg-[#e3d6b8] disabled:cursor-not-allowed text-white font-bold text-xs px-5 py-3 rounded-2xl flex items-center justify-center gap-2 shadow-md">
          <Plus className="w-4 h-4" />
          Criar bloqueio
        </button>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações internas" className="md:col-span-5 bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3 text-xs" />
        {formError && (
          <div className="md:col-span-5 bg-red-50 border border-red-200 text-red-700 rounded-2xl px-4 py-3 text-xs font-semibold">
            {formError}
          </div>
        )}
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {timeOff.map(entry => {
          const professional = professionals.find(item => item.id === entry.professionalId);
          return (
            <div key={entry.id} className="bg-white border border-[#efe7d6] rounded-3xl p-5 shadow-sm flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#f6f0e4] text-[#2b2410] flex items-center justify-center">
                  <CalendarOff className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-[#241f14]">{professional?.name || "Profissional"}</p>
                  <p className="text-xs text-[#8a7e64]">{new Date(entry.start).toLocaleString()} - {new Date(entry.end).toLocaleString()}</p>
                  <p className="text-[10px] text-[#B08C2C] uppercase font-bold mt-1">{entry.source === "cal.com" ? "Sincronizado com Cal.com" : "Pendente/local"}</p>
                  {entry.notes && <p className="text-[11px] text-[#8a7e64] italic mt-1">"{entry.notes}"</p>}
                </div>
              </div>
              <button onClick={() => onDeleteTimeOff(entry)} className="p-2 text-red-600 hover:bg-red-50 rounded-xl">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
