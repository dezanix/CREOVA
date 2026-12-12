import React from 'react';
import {
  AlignCenterHorizontal,
  ArrowUp,
  Copy,
  Group as GroupIcon,
  Lock,
  Spline,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react';
import type {FabricObject} from 'fabric';

interface CanvasFloatingToolbarProps {
  selectedObject: FabricObject | null;
  multiCount: number;
  screenBounds?: {left: number; top: number; width: number; height: number} | null;
  mode?: 'floating' | 'inline';
  onActionDone?: () => void;
  deepParentName?: string | null;
  isLocked: boolean;
  isGroup: boolean;
  canEditNodes: boolean;
  editNodesOnCanvas: boolean;
  onSelectDeepParent: () => void;
  onDuplicate: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onAlignCenter: () => void;
  onBringForward: () => void;
  onToggleLock: () => void;
  onToggleEditNodes: () => void;
  onDelete: () => void;
}

export const CanvasFloatingToolbar: React.FC<CanvasFloatingToolbarProps> = ({
  selectedObject,
  multiCount,
  screenBounds = null,
  mode = 'floating',
  onActionDone,
  deepParentName,
  isLocked,
  isGroup,
  canEditNodes,
  editNodesOnCanvas,
  onSelectDeepParent,
  onDuplicate,
  onGroup,
  onUngroup,
  onAlignCenter,
  onBringForward,
  onToggleLock,
  onToggleEditNodes,
  onDelete,
}) => {
  if (!selectedObject) return null;
  if (mode === 'floating' && !screenBounds) return null;

  const isInline = mode === 'inline';
  const top = screenBounds ? Math.max(46, screenBounds.top - 48) : 0;
  const centerLeft = screenBounds
    ? Math.max(130, screenBounds.left + screenBounds.width / 2)
    : 0;

  const runAction = (fn: () => void) => () => {
    fn();
    onActionDone?.();
  };

  return (
    <div
      style={
        isInline
          ? undefined
          : {top, left: centerLeft, transform: 'translateX(-50%)'}
      }
      className={
        isInline
          ? 'flex flex-wrap items-center gap-1 pb-2 mb-1.5 border-b border-[var(--border-hairline)]'
          : 'absolute z-30 neu-surface rounded-2xl px-2 py-1 flex items-center gap-1 shadow-lg pointer-events-auto'
      }
      data-testid="floating-selection-toolbar"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {deepParentName && (
        <button
          type="button"
          onClick={runAction(onSelectDeepParent)}
          className="neu-btn-accent rounded-xl px-2 py-1 text-[10px] font-semibold cursor-pointer whitespace-nowrap mr-1"
          title="Return selection to parent group"
        >
          ↑ {deepParentName}
        </button>
      )}

      <button
        type="button"
        onClick={runAction(onDuplicate)}
        className="neu-btn rounded-xl p-1.5 cursor-pointer"
        title="Duplicate (Ctrl+D)"
        aria-label="Floating Duplicate"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      {multiCount >= 2 && (
        <button
          type="button"
          onClick={runAction(onGroup)}
          className="neu-btn rounded-xl p-1.5 cursor-pointer"
          title="Group (Ctrl+G)"
          aria-label="Floating Group"
        >
          <GroupIcon className="h-3.5 w-3.5" />
        </button>
      )}

      {isGroup && (
        <button
          type="button"
          onClick={runAction(onUngroup)}
          className="neu-btn rounded-xl p-1.5 cursor-pointer"
          title="Ungroup (Ctrl+Shift+G)"
          aria-label="Floating Ungroup"
        >
          <Ungroup className="h-3.5 w-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={runAction(onAlignCenter)}
        className="neu-btn rounded-xl p-1.5 cursor-pointer"
        title="Center on Artboard"
        aria-label="Floating Align Center"
      >
        <AlignCenterHorizontal className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={runAction(onBringForward)}
        className="neu-btn rounded-xl p-1.5 cursor-pointer"
        title="Bring Forward"
        aria-label="Floating Bring Forward"
      >
        <ArrowUp className="h-3.5 w-3.5" />
      </button>

      {canEditNodes && (
        <button
          type="button"
          onClick={runAction(onToggleEditNodes)}
          className={`rounded-xl p-1.5 cursor-pointer ${
            editNodesOnCanvas ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
          }`}
          title="Edit Vector Nodes"
          aria-label="Floating Edit Vector Nodes"
        >
          <Spline className="h-3.5 w-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={runAction(onToggleLock)}
        className={`neu-btn rounded-xl p-1.5 cursor-pointer ${isLocked ? 'text-amber-500' : ''}`}
        title={isLocked ? 'Unlock' : 'Lock Layer'}
        aria-label="Floating Toggle Lock"
      >
        {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
      </button>

      <button
        type="button"
        onClick={runAction(onDelete)}
        className="neu-btn rounded-xl p-1.5 text-[var(--status-danger)] cursor-pointer"
        title="Delete (Del)"
        aria-label="Floating Delete"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
