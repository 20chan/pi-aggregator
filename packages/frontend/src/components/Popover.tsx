import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const MARGIN = 8;
const MAX_WIDTH = 640;

export interface PopoverProps {
  label: React.ReactNode;
  buttonClassName?: string;
  /** Opens upward, for a button at the bottom of the screen. */
  above?: boolean;
  children: (close: () => void) => React.ReactNode;
}

/** A button with a panel below it, kept inside the viewport; closes on outside click and Escape. */
export function Popover({
  label,
  buttonClassName,
  above = false,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: MAX_WIDTH });
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    const place = () => {
      const rect = button.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      const width = Math.min(MAX_WIDTH, window.innerWidth - 2 * MARGIN);
      const left = Math.min(
        Math.max(rect.left, MARGIN),
        window.innerWidth - width - MARGIN,
      );
      setPosition(
        above
          ? { bottom: window.innerHeight - rect.top + 4, left, width }
          : { top: rect.bottom + 4, left, width },
      );
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, above]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root}>
      <button
        ref={button}
        type="button"
        className={buttonClassName}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {open && (
        <div
          className="fixed z-150 bg-bg border border-fg p-2 max-h-[70dvh] overflow-y-auto"
          style={position}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
