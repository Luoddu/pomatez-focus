import { useEffect, useRef, useState } from "react";

export function useGoalPopover(resetForm: () => void) {
  const root = useRef<HTMLSpanElement>(null);
  const timer = useRef<number>();
  const [open, setOpen] = useState(false);
  const cancelClose = () => window.clearTimeout(timer.current);
  const close = () => { cancelClose(); setOpen(false); };
  const show = () => {
    cancelClose();
    if (!open) { resetForm(); setOpen(true); }
  };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("pointerdown", outside); window.clearTimeout(timer.current); };
  }, [open]);
  return {
    open, show, close,
    bindings: {
      ref: root,
      onMouseEnter: show,
      onMouseLeave: () => {
        cancelClose();
        timer.current = window.setTimeout(() => {
          if (!root.current?.querySelector(".weekgoal-pop :focus")) setOpen(false);
        }, 320);
      },
      onBlur: (event: React.FocusEvent) => {
        if (event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) close();
      },
      onKeyDown: (event: React.KeyboardEvent) => { if (event.key === "Escape") close(); },
    },
  };
}
