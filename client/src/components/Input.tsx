import { useId, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hintText?: string;
  errorText?: string;
  containerClassName?: string;
}

/**
 * Form input field matching Figma `Input` & `_Input / Field`:
 * persistent label, dark surface with lavender focus border / red error border,
 * and helper/error line directly below.
 */
export function Input({
  id,
  label,
  hintText,
  errorText,
  containerClassName = '',
  className = '',
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const hasError = Boolean(errorText);
  const message = errorText || hintText;

  return (
    <div className={`flex flex-col items-start gap-[10px] w-full ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="w-full text-[14px] leading-[21px] font-medium text-[var(--color-contents-primary)]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={hasError || undefined}
        aria-describedby={message ? messageId : undefined}
        className={`w-full bg-[var(--color-input-bg)] rounded-[var(--radius-12)] p-[16px] text-[16px] leading-[24px] font-normal placeholder:text-[var(--primitive-grey)] border transition-colors outline-none focus-visible:outline-none ${
          hasError
            ? 'border-[var(--color-status-error)] focus:border-[var(--color-status-error)] text-[var(--color-status-error)]'
            : 'border-[var(--color-input-border-default)] focus:border-[var(--color-input-border-select)] text-[var(--color-contents-primary)]'
        } ${className}`}
        {...rest}
      />
      {message && (
        <p
          id={messageId}
          role={hasError ? 'alert' : undefined}
          className={`w-full text-[12px] leading-[18px] font-normal ${
            hasError ? 'text-[var(--color-status-error)]' : 'text-[var(--color-contents-secondary)]'
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
