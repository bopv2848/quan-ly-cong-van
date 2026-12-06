"use client";

import { Calendar } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  applyDateVNInputMask,
  formatDateVN,
  parseDateVNToIso,
} from "@/utils/dateVietnam";

interface DateInputVNProps {
  value: string;
  onChange: (isoDate: string) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  ariaLabel?: string;
}

function toDisplayVN(isoValue: string): string {
  if (!isoValue) return "";
  const formatted = formatDateVN(isoValue);
  return formatted === "—" ? "" : formatted;
}

export function DateInputVN({
  value,
  onChange,
  disabled = false,
  required = false,
  placeholder = "dd/mm/yyyy",
  className = "",
  id,
  ariaLabel,
}: DateInputVNProps) {
  const [textValue, setTextValue] = useState<string>(() => toDisplayVN(value));
  const [invalid, setInvalid] = useState(false);
  const nativeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTextValue(toDisplayVN(value));
    setInvalid(false);
  }, [value]);

  function handleTextChange(e: ChangeEvent<HTMLInputElement>) {
    const masked = applyDateVNInputMask(e.target.value, textValue);
    setTextValue(masked);

    const trimmed = masked.trim();
    if (!trimmed) {
      setInvalid(false);
      onChange("");
      return;
    }

    if (/^\d{1,2}[\/-]\d{1,2}[\/-]\d{4}$/.test(trimmed) || /^\d{8}$/.test(trimmed)) {
      const iso = parseDateVNToIso(trimmed);
      if (iso) {
        setInvalid(false);
        onChange(iso);
      } else {
        setInvalid(true);
      }
    } else if (invalid) {
      setInvalid(false);
    }
  }

  function handleBlur() {
    const trimmed = textValue.trim();
    if (!trimmed) {
      setInvalid(false);
      if (value) onChange("");
      return;
    }

    const iso = parseDateVNToIso(trimmed);
    if (iso) {
      setInvalid(false);
      setTextValue(formatDateVN(iso));
      if (iso !== value) onChange(iso);
      return;
    }

    setInvalid(true);
  }

  function handleOpenPicker() {
    if (disabled || !nativeRef.current) return;
    const el = nativeRef.current;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
        return;
      } catch {
        // Bỏ qua nếu trình duyệt chặn showPicker, dùng fallback click bên dưới
      }
    }
    el.focus();
    el.click();
  }

  const safeNativeIso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";

  return (
    <div className="relative flex items-center">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        required={required}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        value={textValue}
        placeholder={placeholder}
        title={
          invalid
            ? "Nhập đúng định dạng dd/mm/yyyy (VD: 30/10/2026)"
            : "Định dạng ngày/tháng/năm (dd/mm/yyyy)"
        }
        onChange={handleTextChange}
        onBlur={handleBlur}
        className={`w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-3 pr-9 text-sm focus:border-brand-navy focus:outline-none disabled:bg-slate-50 ${className} ${
          invalid ? "border-brand-crimson focus:border-brand-crimson" : ""
        }`}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label="Mở lịch chọn ngày"
        onClick={handleOpenPicker}
        className="absolute right-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand-navy disabled:pointer-events-none disabled:opacity-40"
      >
        <Calendar className="h-4 w-4" />
      </button>
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={safeNativeIso}
        onChange={(e) => {
          const picked = e.target.value;
          setInvalid(false);
          setTextValue(picked ? formatDateVN(picked) : "");
          onChange(picked);
        }}
        className="pointer-events-none absolute right-2 bottom-0 h-0 w-0 opacity-0"
      />
    </div>
  );
}
