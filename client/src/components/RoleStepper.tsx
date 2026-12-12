export interface RoleStepperProps {
  value: number;
  min?: number;
  max: number;
  onIncrement: () => void;
  onDecrement: () => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Role count stepper (`Role / Count stepper`) with `-` on the LEFT and `+` on the RIGHT.
 * Keeps compact `29×29px` visual buttons while enforcing `>=44×44px` hit areas via `.touch-target`.
 */
export function RoleStepper({
  value,
  min = 0,
  max,
  onIncrement,
  onDecrement,
  label,
  disabled = false,
  className = '',
}: RoleStepperProps) {
  const canDecrement = !disabled && value > min;
  const canIncrement = !disabled && value < max;

  return (
    <div
      className={`w-full h-[42.5px] bg-[var(--color-surface-primary)] border border-[var(--color-border-primary)] rounded-[var(--radius-100)] px-[8px] py-[6px] flex items-center justify-between ${className}`}
    >
      <button
        type="button"
        onClick={onDecrement}
        disabled={!canDecrement}
        aria-label={label ? `Decrease ${label}` : 'Decrease'}
        className={`touch-target w-[29px] h-[29px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
          canDecrement
            ? 'bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)] cursor-pointer hover:brightness-110 active:scale-95'
            : 'bg-[var(--color-button-disable-bg)] text-[var(--color-button-disable-icon)] cursor-not-allowed'
        }`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M5 12h14" />
        </svg>
      </button>

      <span className="px-[6px] text-[16px] leading-[24px] font-normal tabular-nums text-[var(--color-contents-primary)] text-center select-none">
        {value}
      </span>

      <button
        type="button"
        onClick={onIncrement}
        disabled={!canIncrement}
        aria-label={label ? `Increase ${label}` : 'Increase'}
        className={`touch-target w-[29px] h-[29px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
          canIncrement
            ? 'bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)] cursor-pointer hover:brightness-110 active:scale-95'
            : 'bg-[var(--color-button-disable-bg)] text-[var(--color-button-disable-icon)] cursor-not-allowed'
        }`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
      </button>
    </div>
  );
}
