import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Save, Trash2, Upload, X } from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import {
  deleteSupplierLogoFile,
  deleteSupplierProfile,
  saveSupplierProfile,
  uploadSupplierLogo,
  type SupplierProfileRecord,
} from '../services/portalService';
import {
  getSupplierColorCode,
  resizeSupplierLogoFile,
} from '../utils/supplierAvatar';
import { SupplierLogoBox } from './SupplierLogoBox';

interface SupplierEditModalProps {
  uid: string;
  supplier: Partial<SupplierProfileRecord> | null;
  lang: Language;
  onClose: () => void;
  onSaved: (saved: SupplierProfileRecord) => void;
  onDeleted?: (deletedId: string, deletedName?: string) => void;
}

export function SupplierEditModal({
  uid,
  supplier,
  lang,
  onClose,
  onSaved,
  onDeleted,
}: SupplierEditModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [accountCode, setAccountCode] = useState('');
  const [creditTerms, setCreditTerms] = useState('');
  const [notes, setNotes] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [colorCode, setColorCode] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const s = translations[lang].portalSuppliers;
  const isNew = !supplier?.id || String(supplier.id).startsWith('sup-auto-');

  useEffect(() => {
    if (!supplier) return;
    setName(supplier.name || '');
    setCategory(supplier.category || '');
    setPhone(supplier.phone || '');
    setWhatsapp(supplier.whatsapp || '');
    setAccountCode(
      String(supplier.accountNumber || supplier.accountCode || '').trim(),
    );
    const rawTerms = String(supplier.creditTerms || '').trim();
    if (!rawTerms) {
      setCreditTerms('');
    } else if (/^cod$/i.test(rawTerms)) {
      setCreditTerms('COD');
    } else if (/^cbd$/i.test(rawTerms)) {
      setCreditTerms('CBD');
    } else {
      setCreditTerms(rawTerms.replace(/[^\d]/g, ''));
    }
    setNotes(supplier.notes || '');
    setLogoUrl(supplier.logoUrl || '');
    setColorCode(supplier.colorCode || '');
    setUploadingLogo(false);
    setError(null);
    setSaving(false);
  }, [supplier]);

  useEffect(() => {
    if (!supplier) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || saving || e.defaultPrevented) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'SELECT' || activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return;
      }
      const isClean =
        name === (supplier.name || '') &&
        category === (supplier.category || '') &&
        phone === (supplier.phone || '') &&
        whatsapp === (supplier.whatsapp || '') &&
        accountCode === String(supplier.accountNumber || supplier.accountCode || '').trim() &&
        notes === (supplier.notes || '');
      if (isClean) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [supplier, saving, onClose]);

  if (!supplier) return null;

  const handleLogoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    setError(null);
    try {
      const targetId = supplier.id ? String(supplier.id) : `sup-${Date.now()}`;
      const resizedBlob = await resizeSupplierLogoFile(file, 256);
      const uploadedUrl = await uploadSupplierLogo(uid, targetId, resizedBlob);
      setLogoUrl(uploadedUrl);
    } catch {
      setError(s.saveError);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadingLogo || !name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const targetId =
        supplier.id && !String(supplier.id).startsWith('sup-auto-')
          ? String(supplier.id)
          : `sup-${Date.now()}`;
      const previousLogoUrl = String(supplier.logoUrl || '').trim();
      const cleanTerms = creditTerms.trim();
      let normalizedCreditTerms = '';
      if (/^cod$/i.test(cleanTerms)) {
        normalizedCreditTerms = 'COD';
      } else if (/^cbd$/i.test(cleanTerms)) {
        normalizedCreditTerms = 'CBD';
      } else if (cleanTerms !== '') {
        const digits = cleanTerms.replace(/[^\d]/g, '');
        normalizedCreditTerms = digits
          ? String(Math.max(0, parseInt(digits, 10) || 0))
          : '';
      }
      const saved = await saveSupplierProfile(uid, {
        id: targetId,
        name,
        category,
        phone,
        whatsapp,
        accountCode,
        creditTerms: normalizedCreditTerms,
        notes,
        logoUrl,
        colorCode: colorCode || getSupplierColorCode(name),
      });
      if (previousLogoUrl && previousLogoUrl !== logoUrl.trim()) {
        void deleteSupplierLogoFile(previousLogoUrl);
      }
      onSaved(saved);
      onClose();
    } catch {
      setError(s.saveError);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supplier-edit-modal-title"
    >
      <div
        className="relative flex max-h-[88dvh] sm:max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 sm:py-4">
          <h3
            id="supplier-edit-modal-title"
            className="min-w-0 flex-1 truncate text-base font-bold text-[#0F172A]"
          >
            {isNew && !supplier.name ? s.modalAddTitle : s.modalEditTitle}
          </h3>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={s.cancelBtn}
            className="shrink-0 rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A] cursor-pointer disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 flex-col overflow-hidden">
          <div className="flex-1 min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <div className="flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <SupplierLogoBox
                size="lg"
                name={name || supplier.name || ''}
                logoUrl={logoUrl}
                colorCode={colorCode}
                uploading={uploadingLogo}
                uploadTitle={logoUrl ? s.changeLogo : s.uploadLogo}
                onClick={() => fileInputRef.current?.click()}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#475569]">
                  {s.supplierLogo}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingLogo || saving}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{logoUrl ? s.changeLogo : s.uploadLogo}</span>
                  </button>
                  {logoUrl && (
                    <button
                      type="button"
                      disabled={uploadingLogo || saving}
                      onClick={() => setLogoUrl('')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{s.removeLogo}</span>
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleLogoFileChange}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#475569]">
                  {s.fieldName}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569]">
                  {s.fieldCategory}
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569]">
                  {s.fieldAccountCode}
                </label>
                <input
                  type="text"
                  value={accountCode}
                  onChange={(e) => setAccountCode(e.target.value)}
                  placeholder="e.g. 1003516"
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569]">
                  {s.fieldPhone}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569]">
                  {s.fieldWhatsapp}
                </label>
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569]">
                {s.fieldCreditTerms}
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(['COD', 'CBD', '7', '14', '21', '30', '45', '60'] as const).map(
                  (preset) => {
                    const isSelected =
                      creditTerms.trim().toUpperCase() === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setCreditTerms(isSelected ? '' : preset)
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          isSelected
                            ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#3B6E9C] hover:text-[#3B6E9C]'
                        }`}
                      >
                        {preset === 'COD' || preset === 'CBD'
                          ? preset
                          : `${preset}d`}
                      </button>
                    );
                  },
                )}
              </div>
              <input
                type="text"
                value={creditTerms}
                onChange={(e) => setCreditTerms(e.target.value)}
                placeholder={
                  lang === 'zh'
                    ? '例如：COD、CBD 或 14（天）'
                    : 'e.g. COD, CBD, or 14 (days)'
                }
                className="mt-2 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569]">
                {s.fieldNotes}
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={s.notesPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 sm:py-4">
            <div>
              {!isNew && supplier.id && (
                <button
                  type="button"
                  disabled={saving || uploadingLogo}
                  onClick={async () => {
                    if (!supplier.id || !window.confirm(s.confirmDelete)) return;
                    setSaving(true);
                    try {
                      await deleteSupplierProfile(
                        uid,
                        supplier.id,
                        supplier.name || name,
                        {
                          accountNumber: accountCode,
                          creditTerms,
                          category,
                        },
                      );
                      if (supplier.logoUrl) {
                        void deleteSupplierLogoFile(supplier.logoUrl);
                      }
                      onDeleted?.(supplier.id, supplier.name || name);
                      onClose();
                    } catch {
                      setError(s.saveError);
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{s.deleteBtn}</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                {s.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? s.savingBtn : s.saveBtn}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
