import React, { useState } from 'react';
import {
  ChevronRight,
  CloudCog,
  Delete,
  Lock,
  PersonStanding,
  ShieldCheck,
  Store,
  User as UserIcon,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { APP_API_VERSION } from '../../utils/formatUtils';
import {
  GlassCard,
  KasirInput,
  NeonPrimaryButton,
  OnlineStatusBadge,
  StatusChip,
} from '../ui/GlassUI';

export function LoginScreen() {
  const { isOnline, isLoggingIn, loginError, firebaseConfig, pushOverlay, login } = usePos();
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');

  const handleDigit = (d: string) => {
    if (isLoggingIn || pin.length >= 6) return;
    setPin((prev) => (prev + d).slice(0, 6));
  };

  const handleBackspace = () => {
    if (isLoggingIn) return;
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim() && pin.length === 6 && !isLoggingIn) {
      void login(username.trim(), pin);
    }
  };

  const canLogin = Boolean(username.trim() && pin.length === 6 && !isLoggingIn);

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#0B0F19] via-[#0E1628] to-[#0B0F19] flex items-center justify-center px-4 py-6">
      <div className="w-full max-w-[440px] space-y-4">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs text-[#647085]">v{APP_API_VERSION} • Web Admin</span>
          <OnlineStatusBadge isOnline={isOnline} />
        </div>

        <div className="flex flex-col items-center text-center pt-1">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#00FFAA]/40 bg-[#00FFAA]/12 shadow-[0_0_28px_rgba(0,255,170,0.16)]">
            <Store className="h-8 w-8 text-[#00FFAA]" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#F3F6FC]">KasirPro POS</h1>
          <p className="mt-1 text-sm text-[#9AA5B8]">Portal Web Admin, Gudang DC & Manajemen Cabang</p>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2.5 py-1 text-[11px] font-medium text-[#38BDF8]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Hanya Owner / Admin DC / Admin Cabang (Fitur Kasir dinonaktifkan)</span>
          </div>
        </div>

        <GlassCard>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="login-username" className="block text-xs font-semibold text-[#9AA5B8]">
                Username
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647085]" />
                <input
                  id="login-username"
                  data-testid="login_username_input"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username admin / owner"
                  disabled={isLoggingIn}
                  autoComplete="username"
                  className="w-full rounded-xl border border-white/15 bg-[#0B0F19] pl-9 pr-3 py-2.5 text-sm text-[#F3F6FC] placeholder-[#647085] outline-none focus:border-[#00FFAA]/70"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="login-pin" className="block text-xs font-semibold text-[#9AA5B8]">
                PIN 6 Digit
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647085]" />
                <input
                  id="login-pin"
                  data-testid="login_pin_input"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  disabled={isLoggingIn}
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-white/15 bg-[#0B0F19] pl-9 pr-3 py-2.5 font-mono text-sm tracking-[0.25em] text-[#F3F6FC] placeholder-[#647085] outline-none focus:border-[#00FFAA]/70"
                />
              </div>
            </div>

            {/* Visual 6-dot PIN progress */}
            <div className="flex items-center justify-center gap-2.5 py-0.5">
              {Array.from({ length: 6 }).map((_, idx) => {
                const filled = idx < pin.length;
                return (
                  <span
                    key={idx}
                    className={`h-3 w-3 rounded-full border transition ${
                      filled
                        ? 'border-[#00FFAA] bg-[#00FFAA] shadow-[0_0_8px_rgba(0,255,170,0.6)]'
                        : 'border-white/20 bg-[#101622]'
                    }`}
                  />
                );
              })}
            </div>

            {/* Compact 6-digit PIN Keypad matching Android LoginScreen */}
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={isLoggingIn}
                  onClick={() => handleDigit(digit)}
                  className="rounded-xl border border-white/10 bg-[#101622] py-2.5 font-mono text-base font-bold text-[#F3F6FC] transition hover:border-[#00FFAA]/40 hover:bg-[#1C2433] active:scale-95 cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={() => setPin('')}
                className="rounded-xl border border-white/10 bg-[#101622] py-2.5 text-xs font-semibold text-[#9AA5B8] hover:text-[#F3F6FC] cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={() => handleDigit('0')}
                className="rounded-xl border border-white/10 bg-[#101622] py-2.5 font-mono text-base font-bold text-[#F3F6FC] transition hover:border-[#00FFAA]/40 hover:bg-[#1C2433] active:scale-95 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={handleBackspace}
                aria-label="Hapus digit PIN"
                className="flex items-center justify-center rounded-xl border border-white/10 bg-[#101622] py-2.5 text-[#9AA5B8] hover:text-[#FF4D6D] cursor-pointer"
              >
                <Delete className="h-4 w-4" />
              </button>
            </div>

            {loginError && (
              <div className="rounded-xl border border-[#FF4D6D]/45 bg-[#FF4D6D]/15 px-3 py-2.5 text-xs font-medium text-[#FF4D6D]">
                {loginError}
              </div>
            )}

            <NeonPrimaryButton
              type="submit"
              disabled={!canLogin}
              testId="login_submit_btn"
              className="w-full py-3"
            >
              {isLoggingIn ? 'Memverifikasi...' : 'Masuk ke Admin Portal'}
            </NeonPrimaryButton>
          </form>
        </GlassCard>

        {/* Firebase Project Connection Card matching Android */}
        <GlassCard
          onClick={() => pushOverlay({ type: 'FirebaseConfigModal' })}
          className="hover:border-[#00FFAA]/35"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#00FFAA]/12 text-[#00FFAA]">
                <CloudCog className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#F3F6FC]">Koneksi Firebase</span>
                  <StatusChip
                    label={firebaseConfig.isCustom ? 'Custom' : 'Default'}
                    tone={firebaseConfig.isCustom ? 'blue' : 'green'}
                  />
                </div>
                <p className="truncate font-mono text-[11px] text-[#9AA5B8]">
                  Project ID: {firebaseConfig.projectId}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#647085]" />
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
