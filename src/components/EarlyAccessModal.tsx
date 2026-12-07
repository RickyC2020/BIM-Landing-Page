import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchSignInMethodsForEmail, type User } from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, Loader2, Smartphone, X } from 'lucide-react';
import { auth } from '../firebase';
import type { Language, TranslationContent } from '../i18n/translations';
import {
  linkAppleToCurrentUser,
  registerAdmin,
  sendAdminPasswordReset,
  signInAdmin,
  signInAdminWithApple,
  signInAdminWithGoogle,
} from '../services/portalService';

export type AuthMode = 'signin' | 'register';

interface EarlyAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  t: TranslationContent;
  lang: Language;
  defaultAuthMode?: AuthMode;
  currentUser?: User | null;
  pendingCheckoutLabel?: string | null;
  onAuthSuccess?: () => void;
}

function getNetworkDropMessage(lang: Language): string {
  return lang === 'zh'
    ? '登录时网络连接中断，请检查您的网络后重试。'
    : 'Connection lost while signing in. Please check your internet connection and try again.';
}

function getAuthErrorCodeAndMessage(err: unknown): { code: string; message: string } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const message =
    err instanceof Error && err.message
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';
  return { code, message };
}

function isNetworkDropError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const { code, message } = getAuthErrorCodeAndMessage(err);
  if (code.includes('network-request-failed')) return true;
  return /failed to fetch|networkerror|network request failed|offline|err_internet_disconnected/i.test(
    message,
  );
}

function isPopupDismissedError(err: unknown): boolean {
  const { code } = getAuthErrorCodeAndMessage(err);
  return (
    code.includes('popup-closed-by-user') ||
    code.includes('cancelled-popup-request')
  );
}

function getFriendlyAuthError(err: unknown, lang: Language): string {
  const { code, message: rawMessage } = getAuthErrorCodeAndMessage(err);
  const detail = (code || rawMessage).trim();
  const customEmailRaw =
    typeof err === 'object' &&
    err !== null &&
    'customData' in err &&
    typeof (err as { customData?: unknown }).customData === 'object' &&
    (err as { customData?: unknown }).customData !== null
      ? (err as { customData: { email?: unknown } }).customData.email
      : '';
  const customEmail =
    typeof customEmailRaw === 'string' ? customEmailRaw.trim() : '';
  if (lang === 'zh') {
    if (
      code.includes('invalid-credential') ||
      code.includes('wrong-password') ||
      code.includes('user-not-found')
    ) {
      return '邮箱或密码不正确。如果您之前使用 Google 或 Apple 注册，请点击上方对应按钮登录，或点击“忘记密码？”设置密码。';
    }
    if (code.includes('email-already-in-use')) {
      return '该邮箱已注册账号，请直接使用 Google、Apple 或密码登录。';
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
    if (
      code.includes('popup-closed-by-user') ||
      code.includes('cancelled-popup-request')
    ) {
      return '已取消登录，请重试。';
    }
    if (code.includes('popup-blocked')) {
      return '登录弹窗被浏览器拦截，请允许弹窗后重试。';
    }
    if (code.includes('account-exists-with-different-credential')) {
      return customEmail
        ? `该邮箱（${customEmail}）已关联 Google 或邮箱密码账号。请先使用 Google 或邮箱登录，以将 Apple ID 绑定到现有店铺账本。`
        : '该邮箱已关联 Google 或邮箱密码账号。请先使用 Google 或邮箱登录，以将 Apple ID 绑定到现有店铺账本。';
    }
    if (code.includes('network-request-failed')) {
      return getNetworkDropMessage('zh');
    }
    return detail ? `操作失败（${detail}），请稍后重试。` : '操作失败，请稍后重试。';
  }
  if (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found')
  ) {
    return 'Incorrect email or password. If you signed up with Google or Apple, tap Google or Apple above—or click Forgot Password? to set a password.';
  }
  if (code.includes('email-already-in-use')) {
    return 'An account with this email already exists. Log in with Google, Apple, or your password instead.';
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
  if (
    code.includes('popup-closed-by-user') ||
    code.includes('cancelled-popup-request')
  ) {
    return 'Sign-in was cancelled. Please try again.';
  }
  if (code.includes('popup-blocked')) {
    return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
  }
  if (code.includes('account-exists-with-different-credential')) {
    return customEmail
      ? `An account already exists for ${customEmail} with Google or Email/Password. Please sign in with Google or Email first so your Apple ID links to your existing store ledger.`
      : 'An account already exists with this email using Google or Email/Password. Please sign in with Google or Email first so your Apple ID links to your existing store ledger.';
  }
  if (code.includes('network-request-failed')) {
    return getNetworkDropMessage('en');
  }
  return detail
    ? `Authentication failed (${detail}). Please try again.`
    : 'Authentication failed. Please try again.';
}

export function EarlyAccessModal({
  isOpen,
  onClose,
  t,
  lang,
  defaultAuthMode = 'signin',
  currentUser = null,
  pendingCheckoutLabel = null,
  onAuthSuccess,
}: EarlyAccessModalProps) {
  const [storeName, setStoreName] = useState('');
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>(defaultAuthMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isNetworkErrorState, setIsNetworkErrorState] = useState(false);
  const [emailAlreadyInUse, setEmailAlreadyInUse] = useState(false);
  const [pendingAppleLink, setPendingAppleLink] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [registrationComplete, setRegistrationComplete] = useState(false);

  useEffect(() => {
    setAuthMode(defaultAuthMode);
    setConfirmEmail('');
    setConfirmPassword('');
    setErrorMsg('');
    setIsNetworkErrorState(false);
    setEmailAlreadyInUse(false);
    setPendingAppleLink(false);
    setResetSent(false);
    setRegistrationComplete(false);
  }, [defaultAuthMode, isOpen]);

  useEffect(() => {
    if (!isOpen || !isNetworkErrorState) return;
    const handleOnline = () => {
      setErrorMsg('');
      setIsNetworkErrorState(false);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isOpen, isNetworkErrorState]);

  const handleResetAndClose = useCallback(() => {
    setErrorMsg('');
    setIsNetworkErrorState(false);
    setEmailAlreadyInUse(false);
    setPendingAppleLink(false);
    setResetSent(false);
    setRegistrationComplete(false);
    setStoreName('');
    setEmail('');
    setConfirmEmail('');
    setPassword('');
    setConfirmPassword('');
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (
      isOpen &&
      currentUser &&
      authMode === 'signin' &&
      !registrationComplete &&
      !isSubmitting
    ) {
      setErrorMsg('');
      setIsSubmitting(false);
      handleResetAndClose();
      onAuthSuccess?.();
    }
  }, [
    isOpen,
    currentUser,
    authMode,
    registrationComplete,
    isSubmitting,
    handleResetAndClose,
    onAuthSuccess,
  ]);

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
        setEmailAlreadyInUse(false);
        setResetSent(false);
        setRegistrationComplete(false);
        setStoreName('');
        setEmail('');
        setConfirmEmail('');
        setPassword('');
        setConfirmPassword('');
        onClose();
        onAuthSuccess?.();
      } else {
        setErrorMsg('');
        setEmailAlreadyInUse(false);
        setResetSent(false);
        setRegistrationComplete(false);
        setStoreName('');
        setEmail('');
        setConfirmEmail('');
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
  const hasEmailMismatch =
    isRegistering &&
    confirmEmail.trim().length > 0 &&
    confirmEmail.trim().toLowerCase() !== email.trim().toLowerCase();
  const hasPasswordMismatch =
    isRegistering && confirmPassword.length > 0 && confirmPassword !== password;
  const isPasswordTooShort =
    isRegistering && password.length > 0 && password.length < 6;

  const handleSwitchMode = (nextMode: AuthMode) => {
    setAuthMode(nextMode);
    setConfirmEmail('');
    setConfirmPassword('');
    setShowConfirmPassword(false);
    setErrorMsg('');
    setIsNetworkErrorState(false);
    setEmailAlreadyInUse(false);
    setPendingAppleLink(false);
    setResetSent(false);
  };

  const ensureOnlineBeforeAuth = (): boolean => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsNetworkErrorState(true);
      setErrorMsg(getNetworkDropMessage(lang));
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');
    setIsNetworkErrorState(false);
    setEmailAlreadyInUse(false);
    if (!email.trim() || !password.trim()) return;
    if (isRegistering) {
      if (!storeName.trim()) return;
      if (email.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
        setErrorMsg(t.modal.emailMismatchError);
        return;
      }
      if (password.length < 6) {
        setErrorMsg(t.modal.passwordTooShortError);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(t.modal.passwordMismatchError);
        return;
      }
    }
    if (!ensureOnlineBeforeAuth()) return;

    setIsSubmitting(true);
    try {
      if (isRegistering) {
        await registerAdmin(email, password, storeName, lang);
        if (pendingCheckoutLabel) {
          handleResetAndClose();
          onAuthSuccess?.();
        } else {
          setRegistrationComplete(true);
        }
      } else {
        await signInAdmin(email, password);
        handleResetAndClose();
        onAuthSuccess?.();
      }
    } catch (err) {
      if (isNetworkDropError(err)) {
        setIsNetworkErrorState(true);
        setErrorMsg(getNetworkDropMessage(lang));
      } else {
        const { code } = getAuthErrorCodeAndMessage(err);
        if (isRegistering && code.includes('email-already-in-use')) {
          setEmailAlreadyInUse(true);
        }
        let friendlyMsg = '';
        if (
          !isRegistering &&
          (code.includes('invalid-credential') || code.includes('wrong-password'))
        ) {
          try {
            const methods = await fetchSignInMethodsForEmail(auth, email.trim());
            const hasPassword = methods.includes('password');
            if (!hasPassword && methods.includes('google.com')) {
              friendlyMsg =
                lang === 'zh'
                  ? '此账号通过 Google 创建。请点击上方的 Google 登录，或点击“忘记密码？”设置登录密码。'
                  : 'This account was created with Google. Tap Google above to sign in, or click Forgot Password? to set a password.';
            } else if (!hasPassword && methods.includes('apple.com')) {
              friendlyMsg =
                lang === 'zh'
                  ? '此账号通过 Apple 创建。请点击上方的 Apple 登录，或点击“忘记密码？”设置登录密码。'
                  : 'This account was created with Apple. Tap Apple above to sign in, or click Forgot Password? to set a password.';
            }
          } catch {
            // Fall back to generic OAuth-helpful message when Email Enumeration Protection hides methods
          }
        }
        setErrorMsg(friendlyMsg || getFriendlyAuthError(err, lang));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOAuthSignIn = async (provider: 'google' | 'apple') => {
    if (isSubmitting) return;
    setErrorMsg('');
    setIsNetworkErrorState(false);
    setPendingAppleLink(false);
    if (!ensureOnlineBeforeAuth()) return;
    setIsSubmitting(true);
    try {
      if (provider === 'google') {
        await signInAdminWithGoogle();
      } else {
        await signInAdminWithApple();
      }
      handleResetAndClose();
      onAuthSuccess?.();
    } catch (err) {
      if (isPopupDismissedError(err)) {
        setErrorMsg('');
        setIsNetworkErrorState(false);
        return;
      }
      if (isNetworkDropError(err)) {
        setIsNetworkErrorState(true);
        setErrorMsg(getNetworkDropMessage(lang));
        return;
      }
      if (provider === 'apple') {
        console.error('[AppleSignInError]', err);
        const { code } = getAuthErrorCodeAndMessage(err);
        if (code.includes('account-exists-with-different-credential')) {
          setPendingAppleLink(true);
        }
      }
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleAndLinkApple = async () => {
    if (isSubmitting) return;
    setErrorMsg('');
    setIsNetworkErrorState(false);
    if (!ensureOnlineBeforeAuth()) return;
    setIsSubmitting(true);
    try {
      await signInAdminWithGoogle();
      try {
        await linkAppleToCurrentUser();
      } catch (linkErr) {
        const { code: linkCode } = getAuthErrorCodeAndMessage(linkErr);
        if (!linkCode.includes('provider-already-linked')) {
          throw linkErr;
        }
      }
      setPendingAppleLink(false);
      handleResetAndClose();
      onAuthSuccess?.();
    } catch (err) {
      if (isPopupDismissedError(err)) {
        setErrorMsg('');
        setIsNetworkErrorState(false);
        return;
      }
      if (isNetworkDropError(err)) {
        setIsNetworkErrorState(true);
        setErrorMsg(getNetworkDropMessage(lang));
        return;
      }
      console.error('[AppleSignInError]', err);
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setIsNetworkErrorState(false);
    setResetSent(false);
    if (!email.trim()) {
      setErrorMsg(
        lang === 'zh'
          ? '请先输入您的邮箱地址。'
          : 'Enter your email address above first.',
      );
      return;
    }
    if (!ensureOnlineBeforeAuth()) return;
    try {
      await sendAdminPasswordReset(email);
      setResetSent(true);
    } catch (err) {
      if (isNetworkDropError(err)) {
        setIsNetworkErrorState(true);
        setErrorMsg(getNetworkDropMessage(lang));
      } else {
        setErrorMsg(getFriendlyAuthError(err, lang));
      }
    }
  };

  const m = t.modal;
  const registerSubmitBlocked =
    isRegistering &&
    (hasEmailMismatch || hasPasswordMismatch || isPasswordTooShort);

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
      <div
        className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl transition-all duration-300"
      >
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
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

            {/* Mobile App Coming Soon Notice */}
            <div className="mt-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#475569]">
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#1C608C]" />
                <span>
                  {lang === 'zh'
                    ? 'iOS 与 Android 应用 — 即将上线'
                    : 'iOS & Android Apps — Coming Soon'}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-[#64748B]">
                {lang === 'zh'
                  ? '申请移动端内测请发送邮件至 support@biminvoice.com。'
                  : 'For early mobile beta access, email support@biminvoice.com.'}
              </p>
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

            <h3
              key={`title-${authMode}`}
              id="auth-modal-title"
              className={`mt-3 text-xl font-bold text-[#0F172A] transition-all duration-200 animate-auth-mode ${
                pendingCheckoutLabel ? '' : 'mb-5'
              }`}
            >
              {isRegistering ? m.registerTitle : m.signInTitle}
            </h3>
            {pendingCheckoutLabel && (
              <p className="mt-1 mb-4 text-sm text-[#64748B]">
                {lang === 'zh'
                  ? `请先登录或注册商店账号，然后继续订阅 ${pendingCheckoutLabel}`
                  : `Sign in or register your store account to continue to ${pendingCheckoutLabel} checkout.`}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleOAuthSignIn('google')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition hover:border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Google</span>
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleOAuthSignIn('apple')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
              >
                <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                </svg>
                <span>Apple</span>
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E2E8F0]" />
              <span className="text-[11px] font-medium text-[#94A3B8]">
                {lang === 'zh' ? '或使用邮箱继续' : 'or continue with email'}
              </span>
              <div className="h-px flex-1 bg-[#E2E8F0]" />
            </div>

            <form onSubmit={handleSubmit} className="mt-3 space-y-3">
              {errorMsg && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  <p>{errorMsg}</p>
                  {emailAlreadyInUse && isRegistering && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleSwitchMode('signin')}
                      className="mt-2 inline-flex items-center justify-center rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 shadow-2xs transition hover:bg-rose-50 cursor-pointer"
                    >
                      {m.signInTitle} ({email.trim()})
                    </button>
                  )}
                  {pendingAppleLink && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleGoogleAndLinkApple()}
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
                    >
                      {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>
                        {lang === 'zh'
                          ? '使用 Google 登录并关联 Apple'
                          : 'Continue with Google & Link Apple'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div
                aria-hidden={!isRegistering}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                  isRegistering
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'pointer-events-none grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <div className={isRegistering ? 'pb-0.5' : ''}>
                    <label className="block text-xs font-medium text-[#1E293B]">
                      {m.storeNameLabel}
                    </label>
                    <input
                      type="text"
                      required={isRegistering}
                      disabled={isSubmitting || !isRegistering}
                      tabIndex={isRegistering ? 0 : -1}
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      placeholder={m.storeNamePlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2B649B] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div
                className={`grid grid-cols-1 transition-[grid-template-columns,gap] duration-300 ease-out ${
                  isRegistering
                    ? 'gap-3 sm:grid-cols-[1fr_1fr]'
                    : 'gap-0 sm:grid-cols-[1fr_0fr]'
                }`}
              >
                <div className="min-w-0">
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
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2B649B] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Confirm Email (Create Account mode only) */}
                <div
                  aria-hidden={!isRegistering}
                  className={`grid min-w-0 transition-[grid-template-rows,opacity] duration-300 ease-out ${
                    isRegistering
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'pointer-events-none grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="min-w-0 overflow-hidden">
                    <label className="block truncate text-xs font-medium text-[#1E293B]">
                      {m.confirmEmailLabel}
                    </label>
                    <input
                      type="email"
                      required={isRegistering}
                      disabled={isSubmitting || !isRegistering}
                      tabIndex={isRegistering ? 0 : -1}
                      value={confirmEmail}
                      onChange={(e) => setConfirmEmail(e.target.value)}
                      placeholder={m.confirmEmailPlaceholder}
                      className={`mt-1 w-full rounded-xl border bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none ${
                        hasEmailMismatch
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-[#E2E8F0] focus:border-[#2B649B]'
                      }`}
                    />
                    {hasEmailMismatch && (
                      <p className="mt-1 text-xs font-medium text-rose-600">
                        {m.emailMismatchError}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`grid grid-cols-1 transition-[grid-template-columns,gap] duration-300 ease-out ${
                  isRegistering
                    ? 'gap-3 sm:grid-cols-[1fr_1fr]'
                    : 'gap-0 sm:grid-cols-[1fr_0fr]'
                }`}
              >
                <div className="min-w-0">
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
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={m.passwordPlaceholder}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 pr-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2B649B] focus:bg-white focus:outline-none"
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
                  aria-hidden={!isRegistering}
                  className={`grid min-w-0 transition-[grid-template-rows,opacity] duration-300 ease-out ${
                    isRegistering
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'pointer-events-none grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="min-w-0 overflow-hidden">
                    <label className="block truncate text-xs font-medium text-[#1E293B]">
                      {m.confirmPasswordLabel}
                    </label>
                    <div className="relative mt-1">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required={isRegistering}
                        disabled={isSubmitting || !isRegistering}
                        tabIndex={isRegistering ? 0 : -1}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={m.confirmPasswordPlaceholder}
                        className={`w-full rounded-xl border bg-[#F8FAFC] px-3.5 py-2 pr-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none ${
                          hasPasswordMismatch
                            ? 'border-rose-400 focus:border-rose-500'
                            : 'border-[#E2E8F0] focus:border-[#2B649B]'
                        }`}
                      />
                      <button
                        type="button"
                        disabled={!isRegistering}
                        tabIndex={isRegistering ? 0 : -1}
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
                </div>
              </div>

              {/* Primary Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || registerSubmitBlocked}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B649B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#1E4872] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span key={`cta-${authMode}`} className="animate-auth-mode">
                  {isRegistering ? m.submitRegister : m.submitSignIn}
                </span>
              </button>

              {/* Inline Mode Switch Link */}
              <p
                key={`switch-${authMode}`}
                className="pt-0.5 text-center text-xs text-[#64748B] transition-all duration-200 animate-auth-mode"
              >
                {isRegistering ? m.haveAccountPrefix : m.needAccountPrefix}{' '}
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSwitchMode(isRegistering ? 'signin' : 'register')}
                  className="font-semibold text-[#3B6E9C] transition-colors hover:text-[#2F5A82] hover:underline cursor-pointer"
                >
                  {isRegistering ? m.switchToSignInLink : m.switchToRegisterLink}
                </button>
              </p>
            </form>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
