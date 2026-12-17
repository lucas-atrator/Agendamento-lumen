import React, { useState } from "react";
import { AuthSession } from "../types";
import { apiClient } from "../services/apiClient";
import { Lock, Mail, Eye, EyeOff, ShieldCheck, Loader2 } from "lucide-react";

interface LoginScreenProps {
  onLoginSuccess: (session: AuthSession) => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pending, setPending] = useState<AuthSession | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMessage("");

    if (!email || !password) {
      setError("Por favor, preencha e-mail e senha.");
      return;
    }

    setSubmitting(true);
    try {
      const session = await apiClient.login(email, password);
      if (session.user.needsPasswordChange) {
        apiClient.setAuthToken(session.token);
        setPending(session);
        return;
      }
      await onLoginSuccess(session);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Nao foi possivel entrar no sistema.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) return setError("A nova senha deve ter pelo menos 8 caracteres.");
    if (newPassword === password) return setError("Escolha uma senha diferente da temporaria.");
    if (newPassword !== confirmPassword) return setError("As senhas nao conferem.");
    if (!pending) return;
    setSubmitting(true);
    try {
      const saved = await apiClient.updateMyPassword(password, newPassword);
      await onLoginSuccess({ ...pending, user: saved });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nao foi possivel salvar a nova senha.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    setInfoMessage("Solicite a redefinicao de senha para um administrador da clinica.");
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 relative bg-[#faf7f0]"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#FBF6EA_0%,#faf7f0_55%,#EADFC6_100%)]" />
      <div className="w-full max-w-md bg-white rounded-[32px] shadow-xl border border-[#efe7d6] p-8 md:p-10 space-y-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-[#C9A84C]/5 rounded-full blur-2xl -mr-10 -mt-10"></div>

        <div className="text-center space-y-3">
          <img src="/logo-full.svg" alt="Lúmen Espaço de Beleza" className="mx-auto w-full max-w-[300px] h-auto" />
          <div className="h-[1px] w-12 bg-[#C9A84C] mx-auto my-4"></div>
          <p className="text-xs text-[#8a7e64]">
            Acesse o sistema para gerenciar a agenda do salão
          </p>
        </div>

        {pending ? (
        <form onSubmit={handleSetPassword} className="space-y-4">
          <div className="p-3 bg-[#f6f0e4] border border-[#efe7d6] text-[#2b2410] rounded-2xl text-xs text-center">
            Ola, {pending.user.name}! Por seguranca, crie sua senha pessoal para continuar.
          </div>
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-2xl text-xs text-center">{error}</div>
          )}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider">Nova senha</label>
            <input type={showPassword ? "text" : "password"} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" placeholder="Minimo de 8 caracteres" className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3.5 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all" />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider">Repita a nova senha</label>
            <input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl px-4 py-3.5 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all" />
          </div>
          <label className="flex items-center gap-2 text-[11px] text-[#8a7e64]">
            <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} /> Mostrar senha
          </label>
          <button type="submit" disabled={submitting} className="w-full bg-[#2b2410] text-white py-3.5 rounded-2xl font-semibold text-sm hover:bg-[#1a160b] transition-all shadow-md disabled:opacity-70 flex items-center justify-center gap-2">
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? "Salvando..." : "Salvar senha e entrar"}</span>
          </button>
        </form>
        ) : (
        <form onSubmit={handleLogin} className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-2xl text-xs text-center">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="p-3 bg-green-50 border border-green-200 text-green-800 rounded-2xl text-xs text-center">
              {infoMessage}
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider">
              Usuario / E-mail
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#a89a78] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@evolvify.cloud"
                className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl pl-11 pr-4 py-3.5 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <label className="block text-[11px] font-bold text-[#8a7e64] uppercase tracking-wider">
                Senha
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-[11px] text-[#B08C2C] hover:underline"
              >
                Esqueci minha senha
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#a89a78] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha de acesso"
                className="w-full bg-[#faf7f0] border border-[#efe7d6] rounded-2xl pl-11 pr-12 py-3.5 text-sm focus:border-[#2b2410] focus:ring-1 focus:ring-[#2b2410] outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#a89a78] hover:text-[#2b2410]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#2b2410] text-white py-3.5 rounded-2xl font-semibold text-sm hover:bg-[#1a160b] active:scale-98 transition-all shadow-md mt-6 disabled:opacity-70 flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? "Entrando..." : "Entrar no Sistema"}</span>
          </button>
        </form>
        )}

        <div className="bg-[#F9F9F5] rounded-2xl p-4 border border-[#efe7d6] space-y-2">
          <p className="text-[11px] font-semibold text-[#2b2410] uppercase tracking-wider flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#B08C2C]" />
            Acesso seguro
          </p>
          <p className="text-[10px] text-[#8a7e64]">
            Usuarios antigos para acesso ao sistema devem solicitar a redefinicao de senha para um administrador da clinica.
          </p>
        </div>
      </div>
    </div>
  );
};
