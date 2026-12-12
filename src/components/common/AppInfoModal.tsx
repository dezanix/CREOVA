import React from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {ShieldCheck, X} from 'lucide-react';
import {CreovaLogo} from './CreovaLogo';

interface AppInfoModalProps {
  open: boolean;
  onClose: () => void;
}

export const AppInfoModal: React.FC<AppInfoModalProps> = ({open, onClose}) => {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="About CREOVA"
        >
          <motion.div
            initial={{opacity: 0, scale: 0.96}}
            animate={{opacity: 1, scale: 1}}
            exit={{opacity: 0, scale: 0.96}}
            transition={{duration: 0.16}}
            onClick={(e) => e.stopPropagation()}
            className="neu-surface w-full max-w-md rounded-3xl p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <CreovaLogo size={44} />
                <div>
                  <h2 className="font-display text-xl font-bold tracking-tight">CREOVA</h2>
                  <p className="text-xs text-[var(--text-secondary)]">Create beyond imagination.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="neu-btn rounded-xl p-2 cursor-pointer"
                aria-label="Close application info"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
              <p>
                CREOVA is a local-first, offline-capable creative design studio built with Fabric.js,
                IndexedDB, Origin Private File System, and bundled typography.
              </p>
              <div className="neu-inset rounded-2xl p-3.5 flex items-start gap-2.5 text-xs">
                <ShieldCheck className="h-4 w-4 text-[var(--status-success)] shrink-0 mt-0.5" />
                <span>
                  All projects, palettes, gradients, assets, and exports stay privately on your
                  device with zero cloud uploads.
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
                <span>Release 1.0.0</span>
                <span>Developed by Fahim</span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
