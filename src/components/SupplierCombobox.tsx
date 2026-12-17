import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { findMatchingSavedSupplier } from '@bim/ledger-core';
import type { Language } from '../i18n/translations';

export interface SupplierComboboxProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSelect?: (selectedName: string) => void;
  suppliers: string[];
  lang?: Language;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  wrapperClassName?: string;
  inputClassName?: string;
}

type DropdownOption =
  | { kind: 'saved'; label: string; isFuzzyMatch?: boolean }
  | { kind: 'new'; label: string };

export function SupplierCombobox({
  value,
  onChange,
  onSelect,
  suppliers,
  lang = 'en',
  placeholder,
  required = false,
  disabled = false,
  ariaLabel,
  wrapperClassName,
  inputClassName,
}: SupplierComboboxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [dropdownMode, setDropdownMode] = useState<'all' | 'filter'>('filter');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [dismissedPromptFor, setDismissedPromptFor] = useState<string | null>(null);

  const sortedSuppliers = useMemo(() => {
    const seen = new Map<string, string>();
    for (const raw of suppliers) {
      const clean = String(raw || '').trim();
      if (!clean || clean === 'Unknown Supplier') continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.set(lower, clean);
      }
    }
    return Array.from(seen.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }),
    );
  }, [suppliers]);

  const trimmedValue = value.trim();
  const normalizedValue = trimmedValue.toLowerCase();

  const matchInfo = useMemo(
    () => findMatchingSavedSupplier(value, sortedSuppliers),
    [value, sortedSuppliers],
  );

  const options = useMemo<DropdownOption[]>(() => {
    if (dropdownMode === 'all') {
      return sortedSuppliers.map((name) => ({ kind: 'saved', label: name }));
    }

    const q = normalizedValue;
    const filtered = q
      ? sortedSuppliers.filter((name) => name.toLowerCase().includes(q))
      : sortedSuppliers;

    const list: DropdownOption[] = [];
    if (
      matchInfo.fuzzyMatch &&
      !filtered.some(
        (name) => name.toLowerCase() === matchInfo.fuzzyMatch!.toLowerCase(),
      )
    ) {
      list.push({
        kind: 'saved',
        label: matchInfo.fuzzyMatch,
        isFuzzyMatch: true,
      });
    }

    for (const name of filtered) {
      list.push({ kind: 'saved', label: name });
    }

    const hasExactMatch =
      Boolean(q) &&
      sortedSuppliers.some((name) => name.toLowerCase() === q);

    if (trimmedValue && !hasExactMatch) {
      list.push({ kind: 'new', label: trimmedValue });
    }

    return list;
  }, [dropdownMode, sortedSuppliers, normalizedValue, trimmedValue, matchInfo.fuzzyMatch]);

  // Reset highlighted index whenever options or open state changes
  useEffect(() => {
    if (!isOpen) {
      setHighlightedIndex(-1);
      return;
    }
    if (options.length === 0) {
      setHighlightedIndex(-1);
      return;
    }
    const activeIdx = options.findIndex(
      (opt) =>
        opt.kind === 'saved' && opt.label.toLowerCase() === normalizedValue,
    );
    setHighlightedIndex(activeIdx >= 0 ? activeIdx : 0);
  }, [isOpen, options, normalizedValue]);

  // Keep keyboard-highlighted option scrolled into view
  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIndex}"]`,
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, highlightedIndex]);

  // Outside click dismissal
  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isOpen]);

  // Capture-phase Escape handler so closing the dropdown NEVER closes a parent modal
  useEffect(() => {
    if (!isOpen) return;
    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [isOpen]);

  const handleSelectOption = (opt: DropdownOption) => {
    setDismissedPromptFor(null);
    onChange(opt.label);
    onSelect?.(opt.label);
    setIsOpen(false);
  };

  const showInlineNearMatch =
    Boolean(trimmedValue) &&
    !disabled &&
    !matchInfo.exactMatch &&
    Boolean(matchInfo.fuzzyMatch) &&
    dismissedPromptFor !== normalizedValue;

  const handleToggleChevron = () => {
    if (disabled) return;
    if (isOpen && dropdownMode === 'all') {
      setIsOpen(false);
      return;
    }
    setDropdownMode('all');
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setDropdownMode(trimmedValue ? 'filter' : 'all');
        setIsOpen(true);
        return;
      }
      if (options.length > 0) {
        setHighlightedIndex((prev) =>
          prev < 0 ? 0 : (prev + 1) % options.length,
        );
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setDropdownMode(trimmedValue ? 'filter' : 'all');
        setIsOpen(true);
        return;
      }
      if (options.length > 0) {
        setHighlightedIndex((prev) =>
          prev <= 0 ? options.length - 1 : prev - 1,
        );
      }
      return;
    }

    if (e.key === 'Enter' && isOpen) {
      const target =
        highlightedIndex >= 0 && highlightedIndex < options.length
          ? options[highlightedIndex]
          : options.length === 1
            ? options[0]
            : null;
      if (target) {
        e.preventDefault();
        e.stopPropagation();
        handleSelectOption(target);
      }
    }
  };

  const showClearBtn = isFocused && value.length > 0 && !disabled;

  return (
    <div ref={containerRef} className="relative">
      <div
        className={
          wrapperClassName ||
          'mt-1.5 flex h-10 w-full items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] transition focus-within:border-[#3B6E9C] focus-within:bg-white'
        }
      >
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          required={required}
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onFocus={() => {
            if (disabled) return;
            setIsFocused(true);
            setDropdownMode('filter');
            setIsOpen(true);
          }}
          onBlur={() => {
            setIsFocused(false);
            setIsOpen(false);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            if (!disabled) {
              setDropdownMode('filter');
              setIsOpen(true);
            }
          }}
          onKeyDown={handleInputKeyDown}
          className={
            inputClassName ||
            'h-full min-w-0 flex-1 bg-transparent pl-3.5 pr-1 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none disabled:cursor-not-allowed'
          }
        />

        {showClearBtn && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={lang === 'zh' ? '清除供应商名称' : 'Clear supplier name'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              setDropdownMode('all');
              setIsOpen(true);
              inputRef.current?.focus();
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#94A3B8] transition hover:bg-slate-200/70 hover:text-[#475569] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={
            lang === 'zh' ? '展开已存供应商列表' : 'Toggle saved suppliers list'
          }
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleToggleChevron}
          className="flex h-full shrink-0 items-center justify-center px-2.5 text-[#64748B] transition hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[#3B6E9C]' : ''
            }`}
          />
        </button>
      </div>

      {showInlineNearMatch && matchInfo.fuzzyMatch && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const target = matchInfo.fuzzyMatch!;
              setDismissedPromptFor(null);
              onChange(target);
              onSelect?.(target);
              setIsOpen(false);
            }}
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 cursor-pointer"
          >
            <span className="truncate">
              {lang === 'zh'
                ? `使用已存供应商: ${matchInfo.fuzzyMatch}`
                : `Use saved supplier: ${matchInfo.fuzzyMatch}`}
            </span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setDismissedPromptFor(normalizedValue)}
            className="rounded-full px-2 py-1 text-[11px] font-medium text-[#64748B] transition hover:bg-slate-100 hover:text-[#334155] cursor-pointer"
          >
            {lang === 'zh' ? '保留为新供应商' : 'Keep as new'}
          </button>
        </div>
      )}

      {isOpen && !disabled && (
        <div
          ref={listRef}
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white py-1 shadow-lg"
        >
          {options.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-[#64748B]">
              {lang === 'zh' ? '暂无已存供应商' : 'No saved suppliers yet'}
            </div>
          ) : (
            options.map((opt, idx) => {
              const isHighlighted = idx === highlightedIndex;
              if (opt.kind === 'new') {
                return (
                  <button
                    key={`__new__:${opt.label}`}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    data-option-index={idx}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelectOption(opt)}
                    className={`flex w-full items-center gap-2 border-t border-[#F1F5F9] px-3.5 py-2 text-left text-xs transition cursor-pointer ${
                      isHighlighted
                        ? 'bg-[#F1F5F9] text-[#0F172A]'
                        : 'text-[#475569] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0 text-[#3B6E9C]" />
                    <span className="truncate font-medium">
                      {lang === 'zh'
                        ? `使用新供应商: "${opt.label}"`
                        : `Use new supplier: "${opt.label}"`}
                    </span>
                  </button>
                );
              }

              const isSelected =
                opt.label.toLowerCase() === normalizedValue;
              return (
                <button
                  key={opt.label}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-option-index={idx}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => handleSelectOption(opt)}
                  className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#EFF6FF] font-semibold text-[#1C608C]'
                      : isHighlighted
                        ? 'bg-[#F1F5F9] font-medium text-[#0F172A]'
                        : 'font-medium text-[#0F172A] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {opt.isFuzzyMatch && (
                      <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                        {lang === 'zh' ? '推荐' : 'Match'}
                      </span>
                    )}
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-[#1C608C]" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
