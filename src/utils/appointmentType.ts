export const appointmentTypeChipClass = (type: string): string => {
  const normalized = (type || "").toLowerCase();
  if (normalized.includes("retorno")) return "bg-[#E6EEF4] text-[#2C4A63] border border-[#C9DCEC]";
  if (normalized.includes("primeira")) return "bg-[#DDE6DD] text-[#3E523E] border border-[#C6DAC6]";
  if (normalized.includes("exame")) return "bg-[#F5EEDD] text-[#63532C] border border-[#E8DCC0]";
  if (normalized.includes("acompanhamento")) return "bg-[#FFF5EF] text-[#9A5A43] border border-[#F0D5C8]";
  return "bg-[#f6f0e4] text-[#2b2410] border border-[#E4D9C0]";
};
