import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, MessageCircle, QrCode, RefreshCw, ShieldCheck, TriangleAlert, WifiOff, Wrench } from "lucide-react";
import { apiClient } from "../services/apiClient";
import { SystemUser, WhatsAppIntegrationStatus, WhatsAppQrResponse, WhatsAppStatus } from "../types";

interface WhatsAppViewProps {
  currentUser: SystemUser;
  status?: WhatsAppStatus;
  onStatusChange: (status: WhatsAppStatus) => void;
  onToast: (message: string) => void;
}

const stateLabels: Record<WhatsAppStatus["state"], string> = {
  connected: "Conectado",
  connecting: "Aguardando leitura do QR Code",
  disconnected: "Desconectado",
  unavailable: "Indisponivel"
};

export const WhatsAppView: React.FC<WhatsAppViewProps> = ({ currentUser, status, onStatusChange, onToast }) => {
  const [integration, setIntegration] = useState<WhatsAppIntegrationStatus>();
  const [qr, setQr] = useState<WhatsAppQrResponse>();
  const [loading, setLoading] = useState(true);
  const [qrLoading, setQrLoading] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [error, setError] = useState("");

  const refreshIntegration = useCallback(async () => {
    try {
      const result = await apiClient.getWhatsAppIntegration();
      setIntegration(result);
      onStatusChange(result);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Nao foi possivel consultar a integracao.");
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    void refreshIntegration();
  }, [refreshIntegration]);

  useEffect(() => {
    if ((integration?.state || status?.state) === "connected") {
      setQr(undefined);
      return;
    }

    const interval = window.setInterval(async () => {
      try {
        const nextStatus = await apiClient.getWhatsAppStatus();
        onStatusChange(nextStatus);
        setIntegration((current) => current ? { ...current, ...nextStatus } : current);
        if (nextStatus.connected) {
          setQr(undefined);
          onToast("WhatsApp conectado com sucesso.");
          void refreshIntegration();
        }
      } catch {
        // The detailed error remains available through the manual refresh action.
      }
    }, 3000);

    return () => window.clearInterval(interval);
  }, [integration?.state, onStatusChange, onToast, refreshIntegration, status?.state]);

  const generateQr = async () => {
    setQrLoading(true);
    setError("");
    try {
      const result = await apiClient.getWhatsAppQr();
      setQr(result);
      onStatusChange(result.status);
      setIntegration((current) => current ? { ...current, ...result.status } : current);
      if (result.status.connected) onToast("O WhatsApp ja esta conectado.");
      else if (!result.qrCode && !result.pairingCode) setError("A Evolution ainda nao gerou um QR Code. Aguarde alguns segundos e tente novamente.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Nao foi possivel gerar o QR Code.");
    } finally {
      setQrLoading(false);
    }
  };

  const repairWebhook = async () => {
    setRepairing(true);
    setError("");
    try {
      const result = await apiClient.repairWhatsAppWebhook();
      setIntegration(result);
      onStatusChange(result);
      onToast(result.webhook.healthy ? "Webhook do n8n configurado corretamente." : "A configuracao foi enviada, mas ainda nao foi validada.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Nao foi possivel reparar o webhook.");
    } finally {
      setRepairing(false);
    }
  };

  const currentStatus = integration || status;
  const connected = currentStatus?.state === "connected";

  return (
    <section className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#efe7d6] pb-6">
        <div>
          <p className="text-[10px] uppercase font-bold text-[#B08C2C] mb-2">Canal de atendimento</p>
          <h1 className="text-3xl font-serif text-[#241f14]">Conexao com WhatsApp</h1>
          <p className="text-sm text-[#8a7e64] mt-2">Instância do salão: <strong>{currentStatus?.instanceName || "lumen"}</strong></p>
        </div>
        <button
          type="button"
          onClick={() => void refreshIntegration()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#e3d6b8] bg-white text-[#2b2410] text-xs font-bold rounded-lg disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Atualizar status
        </button>
      </header>

      {error && (
        <div className="flex items-start gap-3 border border-red-200 bg-red-50 text-red-800 px-4 py-3 rounded-lg text-sm">
          <TriangleAlert className="w-5 h-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
        <div className="bg-white border border-[#efe7d6] rounded-lg p-6 md:p-8 min-h-[420px]">
          <div className="flex items-center gap-3 mb-8">
            <div className={`w-11 h-11 flex items-center justify-center rounded-full ${connected ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
              {connected ? <CheckCircle2 className="w-6 h-6" /> : <WifiOff className="w-6 h-6" />}
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-[#a89a78]">Estado atual</p>
              <p className="font-bold text-[#241f14]">{currentStatus ? stateLabels[currentStatus.state] : "Consultando..."}</p>
            </div>
          </div>

          {connected ? (
            <div className="py-12 text-center max-w-md mx-auto">
              <MessageCircle className="w-14 h-14 text-green-700 mx-auto mb-4" />
              <h2 className="font-serif text-2xl">WhatsApp pronto para atendimento</h2>
              <p className="text-sm text-[#8a7e64] mt-3">Os lembretes e as respostas de confirmacao podem usar esta conexao.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-[280px_minmax(0,1fr)] gap-8 items-center">
              <div className="w-[280px] max-w-full aspect-square bg-[#faf7f0] border border-[#efe7d6] rounded-lg flex items-center justify-center overflow-hidden mx-auto">
                {qr?.qrCode ? (
                  <img src={qr.qrCode} alt="QR Code para conectar o WhatsApp" className="w-full h-full object-contain p-3" />
                ) : (
                  <QrCode className="w-20 h-20 text-[#B0B0A0]" />
                )}
              </div>
              <div>
                <h2 className="font-serif text-xl">Conectar aparelho</h2>
                <p className="text-sm text-[#8a7e64] mt-3 leading-6">No celular da clinica, abra WhatsApp, acesse Aparelhos conectados e escolha Conectar um aparelho.</p>
                {qr?.pairingCode && <p className="mt-4 font-mono text-lg font-bold tracking-widest text-[#2b2410]">{qr.pairingCode}</p>}
                <button
                  type="button"
                  onClick={() => void generateQr()}
                  disabled={qrLoading}
                  className="mt-6 inline-flex items-center gap-2 bg-[#2b2410] text-white px-5 py-3 rounded-lg text-xs font-bold disabled:opacity-50"
                >
                  {qrLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
                  {qr?.qrCode ? "Gerar novo QR Code" : "Exibir QR Code"}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="bg-white border border-[#efe7d6] rounded-lg p-6">
          <div className="flex items-center gap-2 mb-5">
            <ShieldCheck className="w-5 h-5 text-[#2b2410]" />
            <h2 className="font-serif text-lg">Confirmacoes n8n</h2>
          </div>
          <div className="space-y-3 text-xs">
            <p className="flex justify-between gap-4"><span className="text-[#8a7e64]">Webhook</span><strong>{integration?.webhook.healthy ? "Operacional" : "Requer atencao"}</strong></p>
            <p className="flex justify-between gap-4"><span className="text-[#8a7e64]">Ativo</span><strong>{integration?.webhook.enabled ? "Sim" : "Nao"}</strong></p>
            <p className="flex justify-between gap-4"><span className="text-[#8a7e64]">Mensagens recebidas</span><strong>{integration?.webhook.messagesUpsertEnabled ? "Ativo" : "Inativo"}</strong></p>
            <p className="flex justify-between gap-4"><span className="text-[#8a7e64]">URL de producao</span><strong>{integration?.webhook.urlMatches ? "Correta" : "Divergente"}</strong></p>
          </div>
          {!integration?.webhook.healthy && currentUser.role === "Administrador" && (
            <button
              type="button"
              onClick={() => void repairWebhook()}
              disabled={repairing}
              className="w-full mt-6 inline-flex items-center justify-center gap-2 border border-[#C9A84C] text-[#8A4F3D] px-4 py-2.5 rounded-lg text-xs font-bold disabled:opacity-50"
            >
              <Wrench className="w-4 h-4" />
              {repairing ? "Reparando..." : "Reparar integracao"}
            </button>
          )}
          {!integration?.webhook.healthy && currentUser.role !== "Administrador" && (
            <p className="mt-5 text-[11px] leading-5 text-[#8A4F3D]">Solicite a um administrador a verificacao do webhook.</p>
          )}
        </aside>
      </div>
    </section>
  );
};
