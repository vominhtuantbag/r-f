import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface RowActionMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  label?: string;
}

export function RowActionMenu({
  open,
  onOpenChange,
  children,
  label = 'Thao tác',
}: RowActionMenuProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    if (!open || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const popW = 200;
    const left = Math.min(rect.right - popW, window.innerWidth - popW - 8);
    const top = rect.bottom + 6;
    setPos({
      top: top + 160 > window.innerHeight ? Math.max(8, rect.top - 160) : top,
      left: Math.max(8, left),
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
      onOpenChange(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onOpenChange(false);
    }
    function onScroll() {
      onOpenChange(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, onOpenChange]);

  return (
    <div className="row-menu">
      <button
        ref={btnRef}
        type="button"
        className={`row-menu-btn${open ? ' is-open' : ''}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => onOpenChange(!open)}
      >
        <span className="kebab" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={popRef}
              id={menuId}
              role="menu"
              className="row-menu-pop row-menu-pop-fixed"
              style={{ top: pos.top, left: pos.left }}
            >
              {children}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
