import React from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {Keyboard, X} from 'lucide-react';
import {useAppStore} from '../../store/useAppStore';

const SHORTCUTS = [
  {keys: 'Ctrl + K', desc: 'Open global command palette'},
  {keys: 'Ctrl + S', desc: 'Save current canvas project'},
  {keys: 'Ctrl + Z', desc: 'Undo last canvas action'},
  {keys: 'Ctrl + Shift + Z', desc: 'Redo canvas action'},
  {keys: 'Ctrl + D', desc: 'Duplicate selected canvas object'},
  {keys: 'Ctrl + A', desc: 'Select all objects on canvas'},
  {keys: 'Delete / Backspace', desc: 'Delete selected canvas object'},
  {keys: 'Escape', desc: 'Close modal or clear selection'},
];

export const ShortcutsModal: React.FC = () => {
  const open = useAppStore((s) => s.shortcutsOpen);
  const setOpen = useAppStore((s) => s.setShortcutsOpen);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
        >
          <motion.div
            initial={{opacity: 0, scale: 0.96}}
            animate={{opacity: 1, scale: 1}}
            exit={{opacity: 0, scale: 0.96}}
            transition={{duration: 0.16}}
            onClick={(e) => e.stopPropagation()}
            className="neu-surface w-full max-w-md rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Keyboard className="h-5 w-5 text-[var(--accent)]" />
                <h2 className="font-display text-lg font-bold">Keyboard Shortcuts</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="neu-btn rounded-xl p-2 cursor-pointer"
                aria-label="Close shortcuts"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.keys}
                  className="flex items-center justify-between gap-4 py-1.5 border-b border-[var(--border-hairline)] last:border-0"
                >
                  <span className="text-sm text-[var(--text-secondary)]">{s.desc}</span>
                  <kbd className="neu-inset-sm font-mono-tabular rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0">
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
