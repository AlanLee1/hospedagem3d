import { splitBold } from '@resort3d/i18n';
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type Ref } from 'react';

export type ButtonVariant = 'cta' | 'primary' | 'secondary' | 'link' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** C2 Button. Disabled uses aria-disabled (stays focusable and explains why via aria-describedby). */
export function Button({ variant = 'primary', size = 'md', loading = false, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-busy={loading || undefined}
      className={['r3d-btn', `r3d-btn--${variant}`, `r3d-btn--${size}`, className].filter(Boolean).join(' ')}
    >
      {loading ? <span className="r3d-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

/** Renders "**bold start.** rest" from i18n texts. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {splitBold(text).map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </>
  );
}

export interface StatusBannerProps {
  tone: 'info' | 'warn';
  text: string;
  /** role="alert" only for offline and 3D error (C2); others are role="status". */
  urgent?: boolean;
  action?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  testId?: string;
}

/** C2 StatusBanner: icon + text (never colour alone), optional action. */
export function StatusBanner({ tone, text, urgent = false, action, onDismiss, dismissLabel, testId }: StatusBannerProps) {
  return (
    <div className={`r3d-banner r3d-banner--${tone}`} role={urgent ? 'alert' : 'status'} data-testid={testId}>
      <span className="r3d-banner__icon" aria-hidden="true">{tone === 'warn' ? '!' : 'i'}</span>
      <p className="r3d-banner__text"><RichText text={text} /></p>
      {action}
      {onDismiss ? (
        <Button variant="icon" size="sm" aria-label={dismissLabel} onClick={onDismiss}>×</Button>
      ) : null}
    </div>
  );
}

export interface StateViewProps {
  icon: string;
  title: string;
  text?: string;
  children?: ReactNode;
  primary?: ReactNode;
  secondary?: ReactNode;
  footnote?: string;
  testId?: string;
}

/** C2 StateView: full-page state; the h1 takes focus when it appears. */
export function StateView({ icon, title, text, children, primary, secondary, footnote, testId }: StateViewProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [title]);
  return (
    <section className="r3d-stateview" data-testid={testId}>
      <span className="r3d-stateview__icon" aria-hidden="true">{icon}</span>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {text ? <p>{text}</p> : null}
      {children}
      <div className="r3d-stateview__actions">{primary}{secondary}</div>
      {footnote ? <p className="r3d-stateview__footnote">{footnote}</p> : null}
    </section>
  );
}

/** C2 Skeleton: placeholder blocks in the final shape; `label` is read by screen readers. */
export function Skeleton({ variant, label }: { variant: 'plan' | 'list'; label: string }) {
  return (
    <div className={`r3d-skeleton r3d-skeleton--${variant}`} aria-busy="true" data-testid={`skeleton-${variant}`}>
      <p role="status" className="r3d-sr-only">{label}</p>
      {Array.from({ length: variant === 'plan' ? 10 : 3 }, (_, i) => (
        <span key={i} className="r3d-skeleton__block" aria-hidden="true" />
      ))}
    </div>
  );
}
