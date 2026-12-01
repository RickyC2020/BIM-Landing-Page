import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, Loader2, Smartphone, X } from 'lucide-react';
import type { Language, TranslationContent } from '../i18n/translations';
import { StoreBadges, type StorePlatform } from './StoreBadges';
import {
  registerAdmin,
  sendAdminPasswordReset,
  signInAdmin,
} from '../services/portalService';

export type AuthMode = 'signin' | 'register';

interface EarlyAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  t: TranslationContent;
  lang: Language;
  defaultPlatform?: StorePlatform;
  defaultAuthMode?: AuthMode;
  appStoreUrl?: string;
  googlePlayUrl?: string;
  currentUser?: User | null;
  onAuthSuccess?: () => void;
}

function getFriendlyAuthError(err: unknown, lang: Language): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  if (lang === 'zh') {
    if (
      code.includes('invalid-credential') ||
      code.includes('wrong-password') ||
      code.includes('user-not-found')
    ) {
      return '邮箱或密码错误，请重试。';
    }
    if (code.includes('email-already-in-use')) {
      return '该邮箱已注册，请直接登录。';
    }
    if (code.includes('weak-password')) {
      return '密码长度至少需要 6 位字符。';
    }
    if (code.includes('invalid-email')) {
      return '请输入有效的邮箱地址。';
    }
    if (code.includes('too-many-requests')) {
      return '尝试次数过多，请稍后再试。';
    }
    if (code.includes('network-request-failed')) {
      return '网络连接失败，请检查网络后重试。';
    }
    return '操作失败，请稍后重试。';
  }
  if (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found')
  ) {
    return 'Incorrect email or password. Please try again.';
  }
  if (code.includes('email-already-in-use')) {
    return 'An account with this email already exists. Try signing in.';
  }
  if (code.includes('weak-password')) {
    return 'Password must be at least 6 characters.';
  }
  if (code.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (code.includes('too-many-requests')) {
    return 'Too many failed attempts. Please wait a moment and try again.';
  }
  if (code.includes('network-request-failed')) {
    return 'Network error while signing in. Check your connection and try again.';
  }
  return 'Authentication failed. Please try again.';
}

export function EarlyAccessModal({
  isOpen,
  onClose,
  t,
  lang,
  defaultAuthMode = 'signin',
  appStoreUrl = '#',
  googlePlayUrl = '#',
  currentUser = null,
  onAuthSuccess,
}: EarlyAccessModalProps) {
  const [storeName, setStoreName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>(defaultAuthMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [registrationComplete, setRegistrationComplete] = useState(false);

  useEffect(() => {
    setAuthMode(defaultAuthMode);
    setConfirmPassword('');
    setErrorMsg('');
    setResetSent(false);
    setRegistrationComplete(false);
  }, [defaultAuthMode, isOpen]);

  const handleResetAndClose = useCallback(() => {
    setErrorMsg('');
    setResetSent(false);
    setRegistrationComplete(false);
    setStoreName('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (isOpen && currentUser && authMode === 'signin' && !registrationComplete) {
      setErrorMsg('');
      setIsSubmitting(false);
      handleResetAndClose();
      onAuthSuccess?.();
    }
  }, [isOpen, currentUser, authMode, registrationComplete, handleResetAndClose, onAuthSuccess]);

  const handleContinueToPortal = () => {
    handleResetAndClose();
    onAuthSuccess?.();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isSubmitting) return;
      if (registrationComplete) {
        setErrorMsg('');
        setResetSent(false);
        setRegistrationComplete(false);
        setStoreName('');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        onClose();
        onAuthSuccess?.();
      } else {
        setErrorMsg('');
        setResetSent(false);
        setRegistrationComplete(false);
        setStoreName('');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, registrationComplete, onClose, onAuthSuccess]);

  if (!isOpen) return null;

  const isRegistering = authMode === 'register';
  const hasPasswordMismatch =
    isRegistering && confirmPassword.length > 0 && confirmPassword !== password;
  const isPasswordTooShort =
    isRegistering && password.length > 0 && password.length < 6;

  const handleSwitchMode = (nextMode: AuthMode) => {
    setAuthMode(nextMode);
    setConfirmPassword('');
    setShowConfirmPassword(false);
    setErrorMsg('');
    setResetSent(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');
    if (!email.trim() || !password.trim()) return;
    if (isRegistering) {
      if (!storeName.trim()) return;
      if (password.length < 6) {
        setErrorMsg(t.modal.passwordTooShortError);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(t.modal.passwordMismatchError);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (isRegistering) {
        await registerAdmin(email, password, storeName, lang);
        setRegistrationComplete(true);
      } else {
        await signInAdmin(email, password);
        handleResetAndClose();
        onAuthSuccess?.();
      }
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setResetSent(false);
    if (!email.trim()) {
      setErrorMsg(
        lang === 'zh'
          ? '请先输入您的邮箱地址。'
          : 'Enter your email address above first.',
      );
      return;
    }
    try {
      await sendAdminPasswordReset(email);
      setResetSent(true);
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err, lang));
    }
  };

  const m = t.modal;
  const registerSubmitBlocked =
    isRegistering && (hasPasswordMismatch || isPasswordTooShort);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          if (registrationComplete) {
            handleContinueToPortal();
          } else {
            handleResetAndClose();
          }
        }
      }}
    >
      <div className="relative flex max-h-[88dvh] sm:max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
        <button
          type="button"
          onClick={registrationComplete ? handleContinueToPortal : handleResetAndClose}
          disabled={isSubmitting}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
          aria-label={m.closeBtn}
        >
          <X className="h-5 w-5" />
        </button>

        {registrationComplete ? (
          <div className="pt-1">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>

            <h3 id="auth-modal-title" className="mt-4 text-xl font-bold text-[#0F172A]">
              {m.welcomeTitle}
            </h3>
            <p className="mt-1 text-sm text-[#64748B]">{m.welcomeSubtitle}</p>

            {/* Mobile vs Web Portal Role Notice */}
            <div className="mt-4 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1C608C]">
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>{m.mobileRoleTitle}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                {m.mobileRoleDesc}
              </p>
            </div>

            {/* Direct Store Download Badges */}
            <div className="mt-4">
              <StoreBadges
                lang={lang}
                appStoreUrl={appStoreUrl}
                googlePlayUrl={googlePlayUrl}
                onFallbackClick={() => handleContinueToPortal()}
              />
              <p className="mt-2 text-[11px] text-[#64748B]">{m.storeLinksNote}</p>
            </div>

            <button
              type="button"
              onClick={handleContinueToPortal}
              className="mt-5 w-full rounded-xl bg-[#3B6E9C] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#2F5A82] cursor-pointer"
            >
              {m.continueToPortalBtn}
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <img
                src="/bim-ledger-logo.jpg"
                alt="BIM"
                className="h-7 w-auto object-contain"
              />
            </div>

            <h3 id="auth-modal-title" className="mt-4 text-xl font-bold text-[#0F172A]">
              {isRegistering ? m.registerTitle : m.signInTitle}
            </h3>
            <p className="mt-1 text-sm text-[#64748B]">
              {isRegistering ? m.registerSubtitle : m.signInSubtitle}
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {errorMsg && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {errorMsg}
                </div>
              )}

              <div
                className={`overflow-hidden transition-all duration-250 ease-out ${
                  isRegistering ? 'max-h-24 opacity-100' : 'max-h-0 opacity-0'
                }`}
              >
                <label className="block text-xs font-medium text-[#1E293B]">
                  {m.storeNameLabel}
                </label>
                <input
                  type="text"
                  required={isRegistering}
                  disabled={isSubmitting || !isRegistering}
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder={m.storeNamePlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E293B] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  {m.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  disabled={isSubmitting}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={m.emailPlaceholder}
                  className={`mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none ${
                    isRegistering ? 'focus:border-[#1E293B]' : 'focus:border-[#3B6E9C]'
                  }`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#1E293B]">
                    {m.passwordLabel}
                  </label>
                  {!isRegistering && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleForgotPassword}
                      className="text-xs font-semibold text-[#3B6E9C] transition-colors hover:text-[#2F5A82] cursor-pointer"
                    >
                      {m.forgotPassword}
                    </button>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={isSubmitting}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={m.passwordPlaceholder}
                    className={`w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 pr-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none ${
                      isRegistering ? 'focus:border-[#1E293B]' : 'focus:border-[#3B6E9C]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {isPasswordTooShort && (
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    {m.passwordTooShortError}
                  </p>
                )}
                {resetSent && !isRegistering && (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">
                    {lang === 'zh'
                      ? `密码重置邮件已发送至 ${email.trim()}。`
                      : `Password reset email sent to ${email.trim()}.`}
                  </p>
                )}
              </div>

              {/* Confirm Password (Create Account mode only) */}
              <div
                className={`overflow-hidden transition-all duration-250 ease-out ${
                  isRegistering ? 'max-h-28 opacity-100' : 'max-h-0 opacity-0'
                }`}
              >
                <label className="block text-xs font-medium text-[#1E293B]">
                  {m.confirmPasswordLabel}
                </label>
                <div className="relative mt-1.5">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required={isRegistering}
                    disabled={isSubmitting || !isRegistering}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={m.confirmPasswordPlaceholder}
                    className={`w-full rounded-xl border bg-[#F8FAFC] px-3.5 py-2.5 pr-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none ${
                      hasPasswordMismatch
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-[#E2E8F0] focus:border-[#1E293B]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    aria-label={
                      showConfirmPassword
                        ? 'Hide confirm password'
                        : 'Show confirm password'
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {hasPasswordMismatch && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {m.passwordMismatchError}
                  </p>
                )}
              </div>

              {/* Primary Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || registerSubmitBlocked}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors duration-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                  isRegistering
                    ? 'bg-[#1E293B] hover:bg-[#0F172A]'
                    : 'bg-[#3B6E9C] hover:bg-[#2F5A82]'
                }`}
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isRegistering ? m.submitRegister : m.submitSignIn}</span>
              </button>

              {/* Subtle Divider */}
              <div className="flex items-center gap-3 py-0.5">
                <div className="h-px flex-1 bg-[#E2E8F0]" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  {isRegistering ? m.haveAccountPrefix : m.needAccountPrefix}
                </span>
                <div className="h-px flex-1 bg-[#E2E8F0]" />
              </div>

              {/* Secondary Stacked Mode Switch Button */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSwitchMode(isRegistering ? 'signin' : 'register')}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors duration-200 cursor-pointer ${
                  isRegistering
                    ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#3B6E9C] hover:border-[#3B6E9C] hover:bg-[#F0F9FF]'
                    : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#1E293B] hover:bg-[#E2E8F0]'
                }`}
              >
                {isRegistering ? m.switchToSignInLink : m.switchToRegisterLink}
              </button>
            </form>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
