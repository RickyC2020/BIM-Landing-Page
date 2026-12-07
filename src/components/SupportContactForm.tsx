import { useEffect, useState, type FormEvent } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Loader2, Mail, Send } from 'lucide-react';
import { auth, db } from '../firebase';
import type { Language } from '../i18n/translations';

interface SupportContactFormProps {
  lang: Language;
  defaultName?: string;
  defaultEmail?: string;
  compact?: boolean;
}

const copy = {
  en: {
    heading: 'Send Us a Message',
    nameLabel: 'Name',
    namePlaceholder: 'Your name or store name',
    emailLabel: 'Email',
    emailPlaceholder: 'you@example.com',
    subjectLabel: 'Subject',
    subjectPlaceholder: 'How can we help?',
    messageLabel: 'Message',
    messagePlaceholder: 'Describe your question, billing issue, or store setup request…',
    submitBtn: 'Send Message',
    sendingBtn: 'Sending…',
    successTitle: "Message sent! We'll reply to {email} within 1 business day.",
    sendAnother: 'Send Another Message',
    fallbackPrompt: 'Prefer your own email app? Email',
    errorRequired: 'Please complete all fields with a valid email address.',
    errorFailed: 'Could not send your message right now. Please email support@biminvoice.com directly.',
  },
  zh: {
    heading: '给我们发送消息',
    nameLabel: '姓名',
    namePlaceholder: '您的姓名或门店名称',
    emailLabel: '邮箱',
    emailPlaceholder: 'you@example.com',
    subjectLabel: '主题',
    subjectPlaceholder: '请问有什么可以帮您？',
    messageLabel: '留言内容',
    messagePlaceholder: '请描述您的问题、账单咨询或门店配置需求…',
    submitBtn: '发送消息',
    sendingBtn: '发送中…',
    successTitle: '消息已发送！我们将在 1 个工作日内回复至 {email}。',
    sendAnother: '再发一条消息',
    fallbackPrompt: '也可以直接发送邮件至',
    errorRequired: '请填写所有必填项并输入有效的邮箱地址。',
    errorFailed: '暂时无法发送消息，请直接发邮件至 support@biminvoice.com。',
  },
} as const;

export function SupportContactForm({
  lang,
  defaultName = '',
  defaultEmail = '',
  compact = false,
}: SupportContactFormProps) {
  const c = copy[lang];
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);

  useEffect(() => {
    if (defaultName && !name) setName(defaultName);
  }, [defaultName, name]);

  useEffect(() => {
    if (defaultEmail && !email) setEmail(defaultEmail);
  }, [defaultEmail, email]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (website.trim()) {
      setSentToEmail(cleanEmail || 'your email');
      setSubject('');
      setMessage('');
      return;
    }

    if (
      !cleanName ||
      !cleanEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
      !cleanSubject ||
      !cleanMessage
    ) {
      setErrorMsg(c.errorRequired);
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'supportMessages'), {
        name: cleanName.slice(0, 120),
        email: cleanEmail.slice(0, 200),
        subject: cleanSubject.slice(0, 200),
        message: cleanMessage.slice(0, 5000),
        uid: auth.currentUser?.uid ?? null,
        source: 'web',
        status: 'new',
        createdAt: serverTimestamp(),
      });

      void fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          subject: cleanSubject,
          message: cleanMessage,
          website: '',
        }),
      }).catch(() => {});

      setSentToEmail(cleanEmail);
      setSubject('');
      setMessage('');
    } catch {
      setErrorMsg(c.errorFailed);
    } finally {
      setSubmitting(false);
    }
  };

  if (sentToEmail) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-relaxed">
              {c.successTitle.replace('{email}', sentToEmail)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setSentToEmail(null)}
                className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-50 cursor-pointer"
              >
                {c.sendAnother}
              </button>
              <a
                href="mailto:support@biminvoice.com"
                className="inline-flex items-center gap-1 font-semibold text-[#1C608C] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>support@biminvoice.com</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className={`rounded-xl border border-[#E2E8F0] bg-white ${compact ? 'p-4' : 'p-5'} space-y-3`}
    >
      <h4 className="text-sm font-bold text-[#0F172A]">{c.heading}</h4>

      {/* Hidden honeypot */}
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-[#334155]">
            {c.nameLabel}
          </label>
          <input
            type="text"
            required
            disabled={submitting}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={c.namePlaceholder}
            className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#334155]">
            {c.emailLabel}
          </label>
          <input
            type="email"
            required
            disabled={submitting}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={c.emailPlaceholder}
            className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#334155]">
          {c.subjectLabel}
        </label>
        <input
          type="text"
          required
          disabled={submitting}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder={c.subjectPlaceholder}
          className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-[#334155]">
          {c.messageLabel}
        </label>
        <textarea
          required
          rows={compact ? 3 : 4}
          disabled={submitting}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={c.messagePlaceholder}
          className="mt-1 w-full resize-y rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="text-[11px] text-[#64748B]">
          {c.fallbackPrompt}{' '}
          <a
            href="mailto:support@biminvoice.com"
            className="font-semibold text-[#3B6E9C] hover:underline"
          >
            support@biminvoice.com
          </a>
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3B6E9C] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{c.sendingBtn}</span>
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" />
              <span>{c.submitBtn}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
