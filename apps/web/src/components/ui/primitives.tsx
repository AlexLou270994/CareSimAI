import React, { useState } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { ChevronDown } from 'lucide-react';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variantStyles: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-teal-700 text-white hover:bg-teal-800 shadow-sm border border-teal-800/20 disabled:bg-slate-300 disabled:text-slate-500',
      secondary:
        'bg-slate-900 text-white hover:bg-slate-800 shadow-sm border border-slate-900 disabled:bg-slate-300 disabled:text-slate-500',
      outline:
        'bg-white text-slate-800 hover:bg-slate-50 border border-slate-300 shadow-xs disabled:opacity-50',
      ghost:
        'bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent disabled:opacity-50',
      danger:
        'bg-rose-600 text-white hover:bg-rose-700 shadow-sm border border-rose-700/20 disabled:opacity-50',
    };

    const sizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-9 px-3 text-xs rounded-lg',
      md: 'min-h-[42px] px-4 py-2 text-sm rounded-xl',
      lg: 'min-h-[48px] px-6 py-3 text-base rounded-xl',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100',
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      'rounded-2xl border border-stone-200/90 bg-[#fffdf9] shadow-sm',
      className
    )}
    {...props}
  />
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: 'neutral' | 'teal' | 'emerald' | 'amber' | 'rose' | 'sky';
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  tone = 'neutral',
  ...props
}) => {
  const toneStyles: Record<NonNullable<BadgeProps['tone']>, string> = {
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    teal: 'bg-teal-50 text-teal-800 border-teal-200',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-rose-50 text-rose-800 border-rose-200',
    sky: 'bg-sky-50 text-sky-800 border-sky-200',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        toneStyles[tone],
        className
      )}
      {...props}
    />
  );
};

export interface ProgressBarProps {
  value: number;
  max?: number;
  className?: string;
  indicatorClassName?: string;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  className,
  indicatorClassName,
  label,
}) => {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
      className={cn('h-2.5 w-full overflow-hidden rounded-full bg-slate-200', className)}
    >
      <div
        className={cn(
          'h-full rounded-full bg-teal-600 transition-all duration-300',
          indicatorClassName
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
};

export interface TabItem<T extends string> {
  id: T;
  label: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  testId?: string;
}

export interface SegmentedTabsProps<T extends string> {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

/** Zugängliche Segment-Tab-Leiste für strukturierte Arbeitsbereiche und Dialoge. */
export function SegmentedTabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  className,
}: SegmentedTabsProps<T>): React.ReactElement {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1',
        className
      )}
    >
      {items.map((item) => {
        const selected = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            data-testid={item.testId}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600',
              selected
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            )}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}

export interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
  testId?: string;
}

/** Auf- und zuklappbarer Bereich für sekundäre Detailinformationen. */
export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  subtitle,
  icon,
  badge,
  defaultOpen = false,
  children,
  className,
  testId,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden',
        className
      )}
      data-testid={testId}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {icon}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900">{title}</span>
              {badge}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
        </div>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200',
            open && 'rotate-180'
          )}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="border-t border-slate-100 px-4 py-3.5">{children}</div>
      )}
    </div>
  );
};
