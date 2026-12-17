import React, { useEffect, useMemo, useRef, useState } from "react";
import Cal, { EmbedEvent, getCalApi } from "@calcom/embed-react";
import { CalendarDays, ExternalLink, RefreshCw } from "lucide-react";
import { BookingContext, CalBookingSuccess, Contact, Patient, Professional, ProfessionalEventType } from "../types";
import { normalizePhone } from "../utils/phone";

interface CalInlineEmbedProps {
  professional?: Professional;
  eventType?: ProfessionalEventType;
  insurance?: string;
  bookingContext?: BookingContext;
  bookingPatient?: Patient;
  bookingContact?: Contact;
  instanceKey?: number;
  onBookingSuccessful: (booking: CalBookingSuccess) => void;
}

function normalizeCalLink(value?: string): string {
  if (!value) return "";
  return value
    .trim()
    .replace(/^https?:\/\/(app\.)?cal\.com\//, "")
    .replace(/^@/, "")
    .replace(/\/$/, "");
}

function getPhoneForCal(patient?: Patient): string {
  if (!patient?.phone) return "";
  const trimmed = patient.phone.trim();
  if (trimmed.startsWith("+")) return trimmed;

  const normalized = patient.normalizedPhone || normalizePhone(patient.phone);
  if (normalized.startsWith("55")) return `+${normalized}`;
  if (normalized.length === 10 || normalized.length === 11) return `+55${normalized}`;
  return normalized ? `+${normalized}` : "";
}

function getNamespace(professional?: Professional, reloadToken = 0, bookingContext?: BookingContext, instanceKey = 0, eventType?: ProfessionalEventType) {
  const stableId = eventType?.calEventTypeId || professional?.calEventTypeId || professional?.id || "empty";
  const bookingId = bookingContext ? `${bookingContext.patientId}-${bookingContext.intent}` : "no-patient";
  return `dentist-${stableId}-${bookingId}-${instanceKey}-${reloadToken}`.replace(/[^a-zA-Z0-9_-]/g, "-");
}

export const CalInlineEmbed: React.FC<CalInlineEmbedProps> = ({
  professional,
  eventType,
  insurance,
  bookingContext,
  bookingPatient,
  bookingContact,
  instanceKey = 0,
  onBookingSuccessful
}) => {
  const [reloadToken, setReloadToken] = useState(0);
  const [status, setStatus] = useState<"empty" | "loading" | "ready" | "slow">("loading");
  const calLink = normalizeCalLink(eventType?.calSlug || professional?.calUsername);
  const namespace = useMemo(
    () => getNamespace(professional, reloadToken, bookingContext, instanceKey, eventType),
    [professional, reloadToken, bookingContext, instanceKey, eventType]
  );
  const onBookingSuccessfulRef = useRef(onBookingSuccessful);
  const lastBookingKeyRef = useRef("");
  const bookingPhone = getPhoneForCal(bookingPatient);
  const bookingEmail = bookingPatient?.email || bookingContact?.email || "";
  const prefillConfig = {
    layout: "month_view",
    useSlotsViewOnSmallScreen: "true",
    ...(bookingPatient ? { name: bookingPatient.name } : {}),
    ...(bookingEmail ? { email: bookingEmail } : {}),
    ...(insurance ? { convenio: insurance } : {}),
    ...(bookingPhone ? {
      attendeePhoneNumber: bookingPhone,
      location: JSON.stringify({
        value: "phone",
        optionValue: bookingPhone
      })
    } : {}),
    ...(bookingContext ? {
      "metadata[clinicPatientId]": bookingContext.patientId,
      "metadata[clinicNormalizedPhone]": bookingPatient ? (bookingPatient.normalizedPhone || normalizePhone(bookingPatient.phone)) : "",
      "metadata[clinicBookingIntent]": bookingContext.intent,
      "metadata[clinicProfessionalId]": professional?.id || "",
      "metadata[clinicAppointmentKind]": eventType?.kind || ""
    } : {})
  };

  useEffect(() => {
    onBookingSuccessfulRef.current = onBookingSuccessful;
  }, [onBookingSuccessful]);

  useEffect(() => {
    if (!professional || !calLink) {
      setStatus("empty");
      return;
    }

    setStatus("loading");
    let cancelled = false;
    const slowTimer = window.setTimeout(() => {
      setStatus((current) => current === "loading" ? "slow" : current);
    }, 9000);
    const readyTimer = window.setTimeout(() => {
      setStatus((current) => current === "loading" ? "ready" : current);
    }, 1800);
    let calApi: Awaited<ReturnType<typeof getCalApi>> | undefined;
    const handleBookingSuccessful = (event: EmbedEvent<"bookingSuccessfulV2">) => {
      const booking = event.detail.data;
      const bookingKey = booking.uid || `${booking.eventTypeId || "event"}-${booking.startTime || "unknown"}`;
      if (lastBookingKeyRef.current === bookingKey) return;
      lastBookingKeyRef.current = bookingKey;
      onBookingSuccessfulRef.current({
        uid: booking.uid,
        title: booking.title,
        startTime: booking.startTime,
        endTime: booking.endTime,
        eventTypeId: booking.eventTypeId,
        status: booking.status,
        professionalId: professional.id
      });
    };

    (async () => {
      const cal = await getCalApi({ namespace });
      if (cancelled) return;
      calApi = cal;
      cal("ui", {
        hideEventTypeDetails: false,
        layout: "month_view"
      });
      cal("on", {
        action: "bookingSuccessfulV2",
        callback: handleBookingSuccessful
      });
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(slowTimer);
      window.clearTimeout(readyTimer);
      calApi?.("off", {
        action: "bookingSuccessfulV2",
        callback: handleBookingSuccessful
      });
    };
  }, [professional, calLink, namespace]);

  if (!professional || !calLink) {
    return (
      <div className="min-h-[420px] bg-white border border-[#efe7d6] rounded-3xl flex items-center justify-center p-8 text-center">
        <div className="max-w-md">
          <CalendarDays className="w-10 h-10 mx-auto text-[#B08C2C] mb-3" />
          <p className="font-bold text-[#241f14]">Cal.com ainda nao conectado para esta profissional.</p>
          <p className="text-xs text-[#8a7e64] mt-2">
            Preencha o link publico do evento em Profissionais, por exemplo lumen/corte.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#efe7d6] rounded-3xl shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-[#faf7f0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-xl text-[#2b2410] italic font-semibold">Marcacao oficial no Cal.com</h3>
          <p className="text-[11px] text-[#8a7e64] mt-0.5">{professional.name} - cal.com/{calLink}</p>
        </div>
        <div className="flex items-center gap-2">
          {professional.calEventTypeId && (
            <span className="text-[10px] font-bold uppercase tracking-wider bg-[#f6f0e4] text-[#2b2410] border border-[#e3d6b8] px-3 py-1 rounded-full">
              Event Type #{professional.calEventTypeId}
            </span>
          )}
          <a
            href={`https://cal.com/${calLink}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-white text-[#2b2410] border border-[#e3d6b8] px-3 py-1 rounded-full hover:bg-[#faf7f0] transition-all"
          >
            <ExternalLink className="w-3 h-3" />
            Abrir
          </a>
        </div>
      </div>

      <div className="relative min-h-[680px] bg-white">
        {status === "slow" && (
          <div className="absolute inset-0 z-10 bg-white flex items-center justify-center p-8 text-center">
            <div className="max-w-sm">
              <CalendarDays className="w-9 h-9 mx-auto text-[#B08C2C] mb-3" />
              <p className="font-bold text-[#241f14]">Cal.com demorou para responder</p>
              <p className="text-xs text-[#8a7e64] mt-2">
                A conexao com o calendario externo ficou lenta. Tente recarregar este bloco ou abrir em nova aba.
              </p>
              <button
                type="button"
                onClick={() => setReloadToken((current) => current + 1)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#2b2410] text-white rounded-xl text-xs font-bold hover:bg-[#1a160b] transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Recarregar Cal.com
              </button>
            </div>
          </div>
        )}

        {status === "loading" && (
          <div className="absolute inset-0 z-10 bg-white flex items-center justify-center p-8 text-center">
            <div className="max-w-sm">
              <CalendarDays className="w-9 h-9 mx-auto text-[#B08C2C] mb-3" />
              <p className="font-bold text-[#241f14]">Carregando Cal.com...</p>
              <p className="text-xs text-[#8a7e64] mt-2">Abrindo a agenda oficial desta profissional.</p>
            </div>
          </div>
        )}

        <Cal
          key={namespace}
          namespace={namespace}
          calLink={calLink}
          style={{ width: "100%", height: "680px", overflow: "scroll" }}
          config={{
            ...prefillConfig
          }}
        />
      </div>
    </div>
  );
};
