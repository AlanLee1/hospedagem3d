import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface DialogProps {
  title: string;
  onClose: () => void;
  closeLabel: string;
  /** `sheet`: bottom sheet (sm/md). `popover`: panel under the header (lg+). */
  variant: 'sheet' | 'popover' | 'modal' | 'full';
  /** Close button with visible text (focused on open) instead of the × icon. */
  closeText?: boolean;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  footer?: ReactNode;
  children: ReactNode;
  testId?: string;
  /** Where the focus goes on close when no real opener existed (focus was on the body at mount). */
  restoreFocus?: () => HTMLElement | null;
}

const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';

/** Modal dialog (C2 StaySearchForm/FilterPanel): focus trapped, Esc closes, focus returns to the opener. */
export function Dialog({ title, onClose, closeLabel, variant, footer, children, testId, closeText = false, onKeyDown, restoreFocus }: DialogProps) {
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  const restore = useRef(restoreFocus);
  restore.current = restoreFocus;
  const [opener] = useState(() => (typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)));
  useEffect(() => {
    const node = root.current!;
    if (!node.contains(document.activeElement)) node.querySelector<HTMLElement>(closeText ? '[data-autofocus]' : 'h2')?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      // After React finishes removing the dialog.
      queueMicrotask(() => {
        if (node.isConnected) return;
        if (opener && opener !== document.body && opener.isConnected) opener.focus();
        else restore.current?.()?.focus();
      });
    };
  }, [opener, closeText]);
  return (
    <div className={`r3d-dialog r3d-dialog--${variant}`}>
      <div className="r3d-dialog__scrim" onClick={onClose} />
      <div
        ref={root}
        className="r3d-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={testId}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
            return;
          }
          onKeyDown?.(e);
          if (e.key !== 'Tab') return;
          const items = [...root.current!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => !x.matches(':disabled') && !x.closest('fieldset:disabled'));
          const first = items[0];
          const last = items.at(-1);
          if (!first || !last) return;
          if (e.shiftKey && (document.activeElement === first || !items.includes(document.activeElement as HTMLElement))) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="r3d-dialog__head">
          <h2 id={titleId} tabIndex={-1} className="r3d-title-2">{title}</h2>
          {closeText ? (
            <button type="button" className="r3d-btn r3d-btn--secondary r3d-btn--sm" data-autofocus onClick={onClose}>
              {closeLabel}
            </button>
          ) : (
            <button type="button" className="r3d-btn r3d-btn--icon" aria-label={closeLabel} onClick={onClose}>
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
        <div className="r3d-dialog__body">{children}</div>
        {footer ? <div className="r3d-dialog__footer">{footer}</div> : null}
      </div>
    </div>
  );
}
