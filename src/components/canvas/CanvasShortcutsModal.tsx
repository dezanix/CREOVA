import React from 'react';
import {Keyboard, X} from 'lucide-react';

interface CanvasShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{title: string; items: Array<{keys: string; label: string}>}> = [
  {
    title: 'Navigation & Viewport',
    items: [
      {keys: 'Space + Drag', label: 'Pan Infinite Canvas'},
      {keys: 'Wheel / Trackpad', label: 'Pan · Ctrl/Pinch = Zoom to Cursor'},
      {keys: 'Ctrl + 0', label: 'Reset Zoom to 100%'},
      {keys: 'Ctrl + 1', label: 'Fit All Artboards'},
      {keys: 'Shift + 1', label: 'Fit Active Artboard'},
      {keys: 'Ctrl + 2', label: 'Fit Selected Object'},
    ],
  },
  {
    title: 'Tools & Vector Editing',
    items: [
      {keys: 'V / A / H / Z', label: 'Select / Direct Node / Hand Pan / Zoom'},
      {keys: 'P / Shift+~ / B', label: 'Bezier Pen / Curvature / Brush'},
      {keys: 'Shift + M', label: 'Shape Builder (Minimal Regions + Alt Subtract)'},
      {keys: 'Ctrl + J / Shift + R', label: 'Join Node Endpoints / Reverse Path'},
      {keys: 'Ctrl + 7 / Ctrl + 8', label: 'Clipping Mask / Combine Compound Path'},
    ],
  },
  {
    title: 'Selection, Layers & History',
    items: [
      {keys: 'Alt + Drag', label: 'Drag-to-Duplicate Object or Break Pen Handle'},
      {keys: 'Shift + Click Corner', label: 'Select Multiple Shape Corners'},
      {keys: 'Double-Click / Ctrl+Click', label: 'Deep Select inside Group'},
      {keys: 'Ctrl + G / Ctrl + Shift + G', label: 'Group / Ungroup'},
      {keys: 'Arrows / Shift + Arrows', label: 'Nudge Object or Selected Nodes 1px / 10px'},
      {keys: 'Ctrl + D / C / V / Z', label: 'Duplicate / Copy / Paste / Undo'},
    ],
  },
];

export const CanvasShortcutsModal: React.FC<CanvasShortcutsModalProps> = ({open, onClose}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="neu-surface w-full max-w-2xl rounded-3xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h3 className="font-display text-base font-bold">Canvas Shortcuts</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Press <kbd className="font-mono-tabular">?</kbd> anytime to toggle this reference.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="neu-btn rounded-xl p-1.5 cursor-pointer"
            aria-label="Close shortcuts dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="neu-inset-sm rounded-2xl p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-[var(--accent)]">{group.title}</div>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div key={item.keys} className="space-y-0.5">
                    <div className="font-mono-tabular text-[10px] font-bold text-[var(--text-primary)]">
                      {item.keys}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">{item.label}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
