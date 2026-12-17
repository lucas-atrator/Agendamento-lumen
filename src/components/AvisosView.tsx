import React, { useEffect, useMemo, useState } from "react";
import { BellRing, CheckCheck, ChevronLeft, Phone, Send, Sparkles, Video } from "lucide-react";
import { Appointment, ClinicSettings, Professional } from "../types";

// Previa de como as mensagens chegam no WhatsApp da cliente.
// Em producao quem envia e o fluxo n8n + Evolution API, usando estes mesmos textos.

interface AvisosViewProps {
  appointments: Appointment[];
  professionals: Professional[];
  settings: ClinicSettings;
  onConfirmAttendance: (appointment: Appointment) => Promise<void> | void;
  onToast: (message: string) => void;
}

type Bubble = { from: "salao" | "cliente"; text: string; time: string };
type StepId = "agendado" | "vespera" | "confirmou" | "remarcar" | "pos";

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const formatDay = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return `${WEEKDAYS[date.getDay()]}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
};

const firstName = (name: string) => name.split(" ")[0];

const STEPS: { id: StepId; label: string; when: string }[] = [
  { id: "agendado", label: "Horário marcado", when: "Na hora em que o horário é marcado" },
  { id: "vespera", label: "Lembrete da véspera", when: "Um dia antes, às 10h" },
  { id: "confirmou", label: "Cliente confirma", when: "Quando ela responde 1" },
  { id: "remarcar", label: "Cliente pede pra remarcar", when: "Quando ela responde 2" },
  { id: "pos", label: "Depois do atendimento", when: "No dia seguinte ao atendimento" }
];

export const AvisosView: React.FC<AvisosViewProps> = ({ appointments, professionals, settings, onConfirmAttendance, onToast }) => {
  const upcoming = useMemo(
    () => appointments
      .filter(a => a.status !== "Cancelado")
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),
    [appointments]
  );
  const [selectedId, setSelectedId] = useState("");
  const [step, setStep] = useState<StepId>("vespera");
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (!selectedId && upcoming.length) {
      setSelectedId((upcoming.find(a => a.status === "Agendado") || upcoming[0]).id);
    }
  }, [upcoming, selectedId]);

  const appointment = upcoming.find(a => a.id === selectedId);
  const professional = professionals.find(p => p.id === appointment?.professionalId);
  const salonName = settings.clinicName || "Lúmen Espaço de Beleza";
  const address = settings.clinicAddress || "";

  useEffect(() => {
    setTyping(true);
    const t = window.setTimeout(() => setTyping(false), 700);
    return () => window.clearTimeout(t);
  }, [step, selectedId]);

  const bubbles: Bubble[] = useMemo(() => {
    if (!appointment) return [];
    const nome = firstName(appointment.patientName);
    const quem = professional ? professional.name : "nossa equipe";
    const dia = formatDay(appointment.date);
    const hora = appointment.time;
    const servico = appointment.type;

    const agendado: Bubble = {
      from: "salao",
      time: "14:02",
      text:
        `Olá, ${nome}! ✨\n\nSeu horário no *${salonName}* está marcado:\n\n` +
        `💇‍♀️ *${servico}* com ${quem}\n📅 ${dia}\n🕐 ${hora}\n📍 ${address}\n\n` +
        `Toleramos até 20 minutos de atraso. Para remarcar, avise com 24h de antecedência. 💛`
    };
    const vespera: Bubble = {
      from: "salao",
      time: "10:00",
      text:
        `Oi, ${nome}! Passando para lembrar do seu horário *amanhã* 💛\n\n` +
        `💇‍♀️ ${servico} com ${quem}\n🕐 ${hora}\n\n` +
        `Você confirma?\n*1* - Sim, estarei lá\n*2* - Preciso remarcar`
    };

    switch (step) {
      case "agendado":
        return [agendado];
      case "vespera":
        return [vespera];
      case "confirmou":
        return [
          vespera,
          { from: "cliente", time: "10:14", text: "1" },
          { from: "salao", time: "10:14", text: `Perfeito, ${nome}! Horário confirmado ✅\nTe esperamos amanhã às ${hora}. Até lá! ✨` }
        ];
      case "remarcar":
        return [
          vespera,
          { from: "cliente", time: "10:20", text: "2" },
          {
            from: "salao",
            time: "10:20",
            text: `Sem problemas, ${nome}! 💛 Já avisamos a ${quem}.\nEm instantes a gente te chama aqui para escolher um novo horário.`
          }
        ];
      case "pos":
        return [
          {
            from: "salao",
            time: "11:00",
            text:
              `Oi, ${nome}! Obrigada por vir ao *${salonName}* ontem 💛\n\n` +
              `Como ficou seu cabelo? Se puder, marque a gente no Instagram *@lumenespacodebeleza* ✨\n\n` +
              `Todo mês temos pacotes promocionais. Quer que eu te avise do próximo?`
          }
        ];
    }
  }, [appointment, professional, step, salonName, address]);

  const simulateConfirm = async () => {
    if (!appointment) return;
    setStep("confirmou");
    try {
      await onConfirmAttendance(appointment);
      onToast(`${firstName(appointment.patientName)} confirmou pelo WhatsApp. Status atualizado na agenda.`);
    } catch {
      onToast("Simulação exibida (não foi possível atualizar o status).");
    }
  };

  const renderText = (text: string) =>
    text.split("\n").map((line, i) => (
      <React.Fragment key={i}>
        {line.split(/(\*[^*]+\*)/g).map((part, j) =>
          part.startsWith("*") && part.endsWith("*") && part.length > 2
            ? <strong key={j}>{part.slice(1, -1)}</strong>
            : <span key={j}>{part}</span>
        )}
        <br />
      </React.Fragment>
    ));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif text-[#2b2410] font-semibold">Avisos ao cliente</h1>
        <p className="text-sm text-[#8a7e64] mt-1">
          Veja exatamente o que a cliente recebe no WhatsApp em cada etapa. As mensagens saem do número do salão.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px] items-start">
        {/* Controles */}
        <div className="space-y-5">
          <section className="bg-white border border-[#efe7d6] rounded-3xl p-5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a89a78] mb-3">1. Escolha um horário da agenda</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {upcoming.slice(0, 8).map(a => {
                const prof = professionals.find(p => p.id === a.professionalId);
                const active = a.id === selectedId;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedId(a.id)}
                    className={`text-left rounded-2xl border px-4 py-3 transition-all ${active ? "border-[#B08C2C] bg-[#f6f0e4] ring-1 ring-[#B08C2C]" : "border-[#efe7d6] hover:bg-[#faf7f0]"}`}
                  >
                    <p className="text-sm font-bold text-[#241f14]">{a.patientName}</p>
                    <p className="text-xs text-[#8a7e64]">{a.type} · {prof?.name || "—"}</p>
                    <p className="text-[11px] text-[#B08C2C] font-semibold mt-1">{formatDay(a.date)} · {a.time} · {a.status}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-[#efe7d6] rounded-3xl p-5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a89a78] mb-3">2. Escolha a mensagem</p>
            <ol className="space-y-2">
              {STEPS.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setStep(s.id)}
                    className={`w-full flex items-center gap-3 rounded-2xl px-4 py-3 text-left border transition-all ${step === s.id ? "border-[#B08C2C] bg-[#f6f0e4]" : "border-transparent hover:bg-[#faf7f0]"}`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${step === s.id ? "bg-[#B08C2C] text-white" : "bg-[#efe7d6] text-[#8a7e64]"}`}>{i + 1}</span>
                    <span>
                      <span className="block text-sm font-bold text-[#241f14]">{s.label}</span>
                      <span className="block text-xs text-[#8a7e64]">{s.when}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>

          <section className="bg-[#2b2410] text-[#f6f0e4] rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C9A84C]" />
              <p className="text-sm font-bold">Teste ao vivo</p>
            </div>
            <p className="text-xs text-[#efe7d6]/80">
              Simule a cliente respondendo "1". O horário muda para <strong>Confirmado</strong> na agenda, igual acontece de verdade.
            </p>
            <button
              type="button"
              onClick={simulateConfirm}
              disabled={!appointment}
              className="inline-flex items-center gap-2 bg-[#C9A84C] hover:bg-[#B08C2C] text-[#2b2410] font-bold text-xs px-4 py-2.5 rounded-xl disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> Cliente respondeu "1"
            </button>
          </section>

          <section className="bg-white border border-[#efe7d6] rounded-3xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <BellRing className="w-4 h-4 text-[#B08C2C]" />
              <p className="text-sm font-bold text-[#241f14]">E para vocês, no salão?</p>
            </div>
            <ul className="text-xs text-[#473f2e] space-y-1.5 list-disc pl-4">
              <li>Quando a cliente confirma, o horário fica verde na agenda.</li>
              <li>Quando ela pede para remarcar, aparece o aviso "Cliente pediu reagendar" no painel.</li>
              <li>A bolinha "WhatsApp" no topo mostra se o número do salão está conectado.</li>
            </ul>
          </section>
        </div>

        {/* Celular */}
        <div className="mx-auto w-full max-w-[360px] lg:sticky lg:top-24">
          <div className="rounded-[2.6rem] bg-[#1a160b] p-3 shadow-2xl">
            <div className="rounded-[2rem] overflow-hidden bg-[#efeae2] flex flex-col h-[640px]">
              <div className="bg-[#075e54] text-white px-3 pt-4 pb-3 flex items-center gap-2">
                <ChevronLeft className="w-5 h-5 opacity-90" />
                <img src="/logo-icon.svg" alt="" className="w-9 h-9 rounded-full bg-white" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{salonName}</p>
                  <p className="text-[11px] opacity-80">{typing ? "digitando..." : "conta comercial"}</p>
                </div>
                <Video className="w-5 h-5 opacity-90" />
                <Phone className="w-4 h-4 opacity-90 ml-2" />
              </div>

              <div
                className="flex-1 overflow-y-auto px-3 py-4 space-y-2"
                style={{ backgroundImage: "radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1px)", backgroundSize: "14px 14px" }}
              >
                <div className="text-center">
                  <span className="inline-block bg-white/80 text-[10px] text-[#54656f] px-2.5 py-1 rounded-lg shadow-sm">HOJE</span>
                </div>
                {!appointment && <p className="text-center text-xs text-[#54656f] mt-10">Nenhum horário na agenda.</p>}
                {typing ? (
                  <div className="bg-white rounded-lg rounded-tl-none px-3 py-2 w-16 shadow-sm">
                    <span className="text-[#8a7e64] text-lg leading-none tracking-widest">···</span>
                  </div>
                ) : bubbles.map((b, i) => (
                  <div key={i} className={`flex ${b.from === "cliente" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] px-2.5 pt-1.5 pb-1 rounded-lg shadow-sm text-[13px] leading-snug text-[#111b21] ${b.from === "cliente" ? "bg-[#d9fdd3] rounded-tr-none" : "bg-white rounded-tl-none"}`}
                    >
                      <div>{renderText(b.text)}</div>
                      <div className="flex items-center justify-end gap-1 text-[10px] text-[#667781] -mt-1">
                        {b.time}
                        {b.from === "cliente" && <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-[#f0f2f5] px-3 py-2 flex items-center gap-2">
                <div className="flex-1 bg-white rounded-full px-4 py-2 text-xs text-[#8696a0]">Mensagem</div>
                <div className="w-9 h-9 rounded-full bg-[#00a884] flex items-center justify-center">
                  <Send className="w-4 h-4 text-white" />
                </div>
              </div>
            </div>
          </div>
          <p className="text-center text-[11px] text-[#8a7e64] mt-3">Prévia: o que a cliente vê no celular dela.</p>
        </div>
      </div>
    </div>
  );
};
