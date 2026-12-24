import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'disabled';
export type ButtonShape = 'rectangle' | 'circle';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style'> {
  variant?: ButtonVariant;
  shape?: ButtonShape;
  size?: ButtonSize;
  fullWidth?: boolean;
  hintText?: string;
  hintVariant?: 'default' | 'error';
  wrapperClassName?: string;
  icon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-button-primary-bg)] text-[var(--color-button-primary-label)] hover:brightness-105 active:scale-[0.99] cursor-pointer',
  secondary:
    'bg-[var(--color-button-secondary-bg)] text-[var(--color-button-secondary-label)] border border-[var(--color-button-secondary-border)] hover:border-[var(--color-border-select)]/60 active:scale-[0.99] cursor-pointer',
  accent:
    'bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)] hover:brightness-110 active:scale-[0.99] cursor-pointer',
  ghost:
    'bg-transparent text-[var(--color-contents-secondary)] hover:bg-[var(--color-button-accent-bg)]/60 hover:text-[var(--color-button-accent-label)] active:scale-[0.99] cursor-pointer',
  disabled:
    'bg-[var(--color-button-disable-bg)] text-[var(--color-button-disable-label)] cursor-not-allowed',
};

/**
 * Core Howling button matching Figma `Button` & `Button + Hint-text`.
 * Supports `primary`, `secondary`, `accent`, `ghost`, and `disabled` variants,
 * plus optional `hintText` (`default` or `error`) directly underneath.
 */
export function Button({
  variant = 'primary',
  shape = 'rectangle',
  size = 'md',
  fullWidth = true,
  hintText,
  hintVariant = 'default',
  wrapperClassName = '',
  icon,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || variant === 'disabled');
  const resolvedVariant: ButtonVariant = isDisabled ? 'disabled' : variant;

  const shapeClasses =
    shape === 'circle'
      ? 'touch-target w-[38px] h-[38px] p-[10px] rounded-[var(--radius-24)] shrink-0'
      : `${fullWidth ? 'w-full' : ''} ${
          size === 'sm' ? 'min-h-[38px] px-[12px] py-[8px]' : `min-h-[46px] px-[16px] ${resolvedVariant === 'secondary' ? 'py-[10px]' : 'py-[11px]'}`
        } rounded-[var(--radius-12)] gap-[6px]`;

  const buttonElement = (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-semibold text-[16px] leading-[24px] transition-all select-none ${shapeClasses} ${VARIANT_CLASSES[resolvedVariant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );

  if (!hintText) {
    return buttonElement;
  }

  return (
    <div className={`flex flex-col items-center gap-[6px] ${fullWidth ? 'w-full' : ''} ${wrapperClassName}`}>
      {buttonElement}
      <p
        role={hintVariant === 'error' ? 'alert' : undefined}
        className={`w-full text-center text-[12px] leading-[18px] font-normal ${
          hintVariant === 'error'
            ? 'text-[var(--color-status-error)]'
            : 'text-[var(--color-contents-secondary)]'
        }`}
      >
        {hintText}
      </p>
    </div>
  );
}
