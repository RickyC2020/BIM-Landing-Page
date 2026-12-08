import { Camera, Loader2, X } from 'lucide-react';
import {
  getSupplierColorCode,
  getSupplierInitials,
} from '../utils/supplierAvatar';

interface SupplierLogoBoxProps {
  name: string;
  logoUrl?: string;
  colorCode?: string;
  size?: 'md' | 'lg';
  uploading?: boolean;
  uploadTitle?: string;
  deleteTitle?: string;
  onClick?: () => void;
  onDelete?: () => void;
}

export function SupplierLogoBox({
  name,
  logoUrl,
  colorCode,
  size = 'md',
  uploading = false,
  uploadTitle,
  deleteTitle,
  onClick,
  onDelete,
}: SupplierLogoBoxProps) {
  const initials = getSupplierInitials(name);
  const bgColor = getSupplierColorCode(name, colorCode);
  const sizeClass =
    size === 'lg'
      ? 'h-16 w-16 rounded-2xl text-lg'
      : 'h-10 w-10 rounded-xl text-xs';
  const iconClass = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';

  const content = (
    <>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={name || 'Supplier Logo'}
          loading="lazy"
          decoding="async"
          className="h-full w-full bg-white object-contain p-0.5"
        />
      ) : (
        <span className="select-none font-bold tracking-tight text-white">
          {initials}
        </span>
      )}

      {uploading ? (
        <span className="absolute inset-0 flex items-center justify-center bg-slate-900/55 text-white">
          <Loader2 className={`${iconClass} animate-spin`} />
        </span>
      ) : (
        onClick && (
          <span className="absolute inset-0 flex items-center justify-center bg-slate-900/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
            <Camera className={iconClass} />
          </span>
        )
      )}
    </>
  );

  const baseClass = `group relative flex shrink-0 items-center justify-center overflow-hidden ${sizeClass} ${
    logoUrl
      ? 'border border-[#E2E8F0] bg-white shadow-2xs'
      : 'shadow-2xs'
  }`;

  const style = logoUrl ? undefined : { backgroundColor: bgColor };

  if (onClick) {
    return (
      <div className="group/logo relative shrink-0">
        <button
          type="button"
          onClick={onClick}
          disabled={uploading}
          title={uploadTitle}
          aria-label={uploadTitle || name}
          style={style}
          className={`${baseClass} cursor-pointer transition hover:ring-2 hover:ring-[#3B6E9C]/40 disabled:cursor-wait`}
        >
          {content}
        </button>
        {logoUrl && onDelete && !uploading && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            title={deleteTitle || 'Delete Logo'}
            aria-label={deleteTitle || 'Delete Logo'}
            className="absolute -right-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-rose-600 opacity-0 shadow-xs transition-opacity hover:bg-rose-50 group-hover/logo:opacity-100 focus:opacity-100 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div style={style} className={baseClass}>
      {content}
    </div>
  );
}
