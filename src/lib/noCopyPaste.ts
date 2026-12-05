import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ClipboardEvent, DragEvent, KeyboardEvent, MouseEvent, SyntheticEvent } from 'react';

export const NO_COPY_PASTE_MESSAGE =
  'Chế độ bảo vệ TriThức Quest: Cấm sao chép (Copy) và dán (Paste) nội dung câu hỏi.';

export function useNoCopyPasteGuard(active = true) {
  const [warning, setWarning] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const triggerWarning = useCallback(() => {
    setWarning(NO_COPY_PASTE_MESSAGE);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setWarning(null);
      timerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  // Optional window-level clipboard & shortcut block while an arena/quiz round is active
  useEffect(() => {
    if (!active) return;

    const handleClipboard = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      triggerWarning();
    };

    const handleContextMenu = (e: globalThis.MouseEvent) => {
      e.preventDefault();
      triggerWarning();
    };

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'x' || key === 'v' || key === 'a')) {
        e.preventDefault();
        e.stopPropagation();
        triggerWarning();
      } else if ((e.shiftKey || e.ctrlKey) && e.key === 'Insert') {
        e.preventDefault();
        e.stopPropagation();
        triggerWarning();
      }
    };

    window.addEventListener('copy', handleClipboard, true);
    window.addEventListener('cut', handleClipboard, true);
    window.addEventListener('paste', handleClipboard, true);
    window.addEventListener('contextmenu', handleContextMenu, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('copy', handleClipboard, true);
      window.removeEventListener('cut', handleClipboard, true);
      window.removeEventListener('paste', handleClipboard, true);
      window.removeEventListener('contextmenu', handleContextMenu, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [active, triggerWarning]);

  const elementGuardProps = useMemo(
    () => ({
      onCopy: (e: ClipboardEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        triggerWarning();
      },
      onCut: (e: ClipboardEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        triggerWarning();
      },
      onPaste: (e: ClipboardEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        triggerWarning();
      },
      onDrop: (e: DragEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        triggerWarning();
      },
      onDragStart: (e: DragEvent<HTMLElement>) => {
        e.preventDefault();
      },
      onContextMenu: (e: MouseEvent<HTMLElement>) => {
        e.preventDefault();
        triggerWarning();
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        const key = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'x' || key === 'v')) {
          e.preventDefault();
          e.stopPropagation();
          triggerWarning();
        } else if ((e.shiftKey || e.ctrlKey) && e.key === 'Insert') {
          e.preventDefault();
          e.stopPropagation();
          triggerWarning();
        }
      },
    }),
    [triggerWarning]
  );

  const blockSelectProps = useMemo(
    () => ({
      onSelect: (e: SyntheticEvent<HTMLElement>) => {
        const sel = window.getSelection();
        if (sel && sel.toString().length > 0) {
          sel.removeAllRanges();
        }
        e.preventDefault();
      },
    }),
    []
  );

  return {
    guardWarning: warning,
    triggerGuardWarning: triggerWarning,
    elementGuardProps,
    blockSelectProps,
  };
}
