import React, {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Frame,
  Group as GroupIcon,
  Image as ImageIcon,
  Lock,
  PenTool,
  Search,
  Shapes,
  Trash2,
  Type,
  Ungroup,
  Unlock,
} from 'lucide-react';
import {Group, type FabricObject} from 'fabric';
import type {CanvasPage} from '../../types/creova';

export interface LayerItem {
  id: string;
  name: string;
  type: string;
  artboardId?: string;
  visible: boolean;
  locked: boolean;
  opacity?: number;
  blendMode?: string;
  index: number;
  ref: FabricObject;
}

interface CanvasLayersPanelProps {
  layers: LayerItem[];
  artboards?: CanvasPage[];
  activeArtboardId?: string;
  selectedIds: string[];
  onSelectArtboard?: (artboardId: string) => void;
  onSelectLayer: (obj: FabricObject) => void;
  onSelectNestedChild?: (parentGroup: Group, child: FabricObject) => void;
  onToggleVisibility: (obj: FabricObject) => void;
  onToggleLock: (obj: FabricObject) => void;
  onRenameLayer: (obj: FabricObject, name: string) => void;
  onMoveLayer: (obj: FabricObject, direction: 'up' | 'down') => void;
  onReorderLayer: (fromIndex: number, toIndex: number) => void;
  onDuplicateLayer: (obj: FabricObject) => void;
  onDeleteLayer: (obj: FabricObject) => void;
  onGroupSelected: () => void;
  onUngroupSelected: () => void;
}

function getLayerTypeBadge(type: string) {
  if (type === 'group') return {Icon: GroupIcon, color: 'text-indigo-500', label: 'Group'};
  if (type === 'i-text' || type === 'textbox' || type === 'text') {
    return {Icon: Type, color: 'text-emerald-600', label: 'Text'};
  }
  if (type === 'image') return {Icon: ImageIcon, color: 'text-amber-500', label: 'Image'};
  if (type === 'path') return {Icon: PenTool, color: 'text-pink-500', label: 'Vector'};
  return {Icon: Shapes, color: 'text-[var(--accent)]', label: type};
}

export const CanvasLayersPanel: React.FC<CanvasLayersPanelProps> = ({
  layers,
  artboards = [],
  activeArtboardId,
  selectedIds,
  onSelectArtboard,
  onSelectLayer,
  onSelectNestedChild,
  onToggleVisibility,
  onToggleLock,
  onRenameLayer,
  onMoveLayer,
  onReorderLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onGroupSelected,
  onUngroupSelected,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [collapsedArtboards, setCollapsedArtboards] = useState<Record<string, boolean>>({});

  const visibleLayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return layers.filter((l) => {
      const matchesQuery =
        !q || l.name.toLowerCase().includes(q) || l.type.toLowerCase().includes(q);
      const matchesType =
        typeFilter === 'all' ||
        (typeFilter === 'text' && (l.type === 'i-text' || l.type === 'textbox' || l.type === 'text')) ||
        (typeFilter === 'group' && l.type === 'group') ||
        (typeFilter === 'vector' && l.type === 'path') ||
        (typeFilter === 'shape' && !['i-text', 'textbox', 'text', 'group', 'image'].includes(l.type)) ||
        (typeFilter === 'image' && l.type === 'image');
      return matchesQuery && matchesType;
    });
  }, [layers, search, typeFilter]);

  const groupedByArtboard = useMemo(() => {
    if (artboards.length === 0) {
      return [{artboard: null as CanvasPage | null, items: visibleLayers}];
    }
    const map = new Map<string, LayerItem[]>();
    artboards.forEach((ab) => map.set(ab.id, []));
    const scratchpad: LayerItem[] = [];
    visibleLayers.forEach((l) => {
      if (l.artboardId && map.has(l.artboardId)) {
        map.get(l.artboardId)!.push(l);
      } else if (artboards[0]) {
        map.get(artboards[0].id)!.push(l);
      } else {
        scratchpad.push(l);
      }
    });
    const sections = artboards.map((ab) => ({
      artboard: ab as CanvasPage | null,
      items: map.get(ab.id) ?? [],
    }));
    if (scratchpad.length > 0) {
      sections.push({artboard: null, items: scratchpad});
    }
    return sections;
  }, [artboards, visibleLayers]);

  const renderLayerRow = (layer: LayerItem) => {
    const isSelected = selectedIds.includes(layer.id);
    const isGroup = layer.ref instanceof Group;
    const nestedItems = isGroup ? (layer.ref as Group).getObjects() : [];
    const isExpanded = !!expandedGroups[layer.id];
    const badge = getLayerTypeBadge(layer.type);
    const BadgeIcon = badge.Icon;

    return (
      <div key={`${layer.id}-${layer.index}`} className="space-y-1">
        <div
          draggable
          onDragStart={() => setDragIndex(layer.index)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragIndex !== null && dragIndex !== layer.index) {
              onReorderLayer(dragIndex, layer.index);
            }
            setDragIndex(null);
          }}
          onClick={() => onSelectLayer(layer.ref)}
          className={`rounded-xl px-2 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer transition ${
            isSelected
              ? 'neu-inset text-[var(--accent)]'
              : 'neu-surface-sm hover:opacity-95'
          } ${!layer.visible ? 'opacity-55' : ''}`}
        >
          {isGroup && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpandedGroups((prev) => ({...prev, [layer.id]: !prev[layer.id]}));
              }}
              className="p-0.5 text-[var(--text-muted)] cursor-pointer shrink-0"
              aria-label="Expand group"
            >
              {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>
          )}

          <BadgeIcon className={`h-3.5 w-3.5 shrink-0 ${badge.color}`} />

          <div className="min-w-0 flex-1">
            {editingId === layer.id ? (
              <input
                type="text"
                autoFocus
                value={draftName}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={() => {
                  onRenameLayer(layer.ref, draftName.trim() || layer.name);
                  setEditingId(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onRenameLayer(layer.ref, draftName.trim() || layer.name);
                    setEditingId(null);
                  }
                }}
                className="neu-inset-sm w-full rounded px-1.5 py-0.5 text-xs outline-none"
              />
            ) : (
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingId(layer.id);
                  setDraftName(layer.name);
                }}
                className="text-xs font-semibold truncate flex items-center gap-1"
                title="Double-click to rename"
              >
                <span className="truncate">{layer.name}</span>
              </div>
            )}
            <div className="text-[10px] text-[var(--text-muted)] capitalize flex items-center gap-1.5">
              <span>{badge.label}</span>
              {isGroup && <span>· {nestedItems.length}</span>}
              {layer.opacity !== undefined && layer.opacity < 1 && (
                <span>· {Math.round(layer.opacity * 100)}%</span>
              )}
              {layer.blendMode && layer.blendMode !== 'source-over' && (
                <span>· {layer.blendMode}</span>
              )}
            </div>
          </div>

          <div
            className="flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onMoveLayer(layer.ref, 'up')}
              className="p-1 rounded hover:bg-[var(--accent-soft)] cursor-pointer"
              title="Bring forward"
              aria-label="Bring forward"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onMoveLayer(layer.ref, 'down')}
              className="p-1 rounded hover:bg-[var(--accent-soft)] cursor-pointer"
              title="Send backward"
              aria-label="Send backward"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onToggleVisibility(layer.ref)}
              className="p-1 rounded hover:bg-[var(--accent-soft)] cursor-pointer"
              title={layer.visible ? 'Hide layer' : 'Show layer'}
              aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
            >
              {layer.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => onToggleLock(layer.ref)}
              className={`p-1 rounded hover:bg-[var(--accent-soft)] cursor-pointer ${
                layer.locked ? 'text-amber-500' : ''
              }`}
              title={layer.locked ? 'Unlock layer' : 'Lock layer'}
              aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
            >
              {layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => onDuplicateLayer(layer.ref)}
              className="p-1 rounded hover:bg-[var(--accent-soft)] cursor-pointer"
              title="Duplicate layer"
              aria-label="Duplicate layer"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteLayer(layer.ref)}
              className="p-1 rounded text-[var(--status-danger)] hover:bg-[var(--accent-soft)] cursor-pointer"
              title="Delete layer"
              aria-label="Delete layer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Nested Children Tree (clickable for Deep Selection!) */}
        {isGroup && isExpanded && (
          <div className="ml-4 pl-2 border-l border-[var(--border-hairline)] space-y-1">
            {nestedItems.map((child, idx) => {
              const childMeta = child as unknown as {creovaId?: string; creovaName?: string};
              const childBadge = getLayerTypeBadge(child.type || 'object');
              const ChildIcon = childBadge.Icon;
              const childSelected = Boolean(childMeta.creovaId && selectedIds.includes(childMeta.creovaId));
              return (
                <button
                  key={`${childMeta.creovaId || 'child'}-${idx}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNestedChild?.(layer.ref as Group, child);
                  }}
                  className={`w-full rounded-lg px-2 py-1 text-[11px] flex items-center justify-between gap-1.5 cursor-pointer ${
                    childSelected
                      ? 'neu-inset text-[var(--accent)] font-semibold'
                      : 'neu-inset-sm text-[var(--text-secondary)] hover:opacity-90'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <ChildIcon className={`h-3 w-3 shrink-0 ${childBadge.color}`} />
                    <span className="truncate capitalize">
                      {childMeta.creovaName || child.type}
                    </span>
                  </span>
                  <span className="text-[9px] text-[var(--text-muted)] shrink-0">nested</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-secondary)]">
          Layers ({layers.length})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onGroupSelected}
            className="neu-btn rounded-lg p-1.5 cursor-pointer"
            title="Group selected objects (Ctrl+G)"
            aria-label="Group selected"
          >
            <GroupIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onUngroupSelected}
            className="neu-btn rounded-lg p-1.5 cursor-pointer"
            title="Ungroup selected group (Ctrl+Shift+G)"
            aria-label="Ungroup selected"
          >
            <Ungroup className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex items-center gap-1.5">
        <div className="neu-inset-sm flex-1 flex items-center gap-1.5 rounded-xl px-2.5 py-1">
          <Search className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter layers..."
            className="w-full bg-transparent text-[11px] outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="neu-inset-sm rounded-xl px-2 py-1 text-[11px] outline-none"
          aria-label="Filter layer type"
        >
          <option value="all">All</option>
          <option value="shape">Shapes</option>
          <option value="vector">Vectors</option>
          <option value="text">Text</option>
          <option value="group">Groups</option>
          <option value="image">Images</option>
        </select>
      </div>

      {visibleLayers.length === 0 && artboards.length <= 1 ? (
        <div className="neu-inset-sm rounded-2xl p-4 text-center text-xs text-[var(--text-muted)]">
          {layers.length === 0
            ? 'No objects on canvas yet. Add shapes, text, or images from the left toolbar.'
            : 'No layers match your filter.'}
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[26rem] overflow-y-auto pr-0.5">
          {groupedByArtboard.map(({artboard, items}) => {
            if (!artboard) {
              return <div key="scratchpad" className="space-y-1.5">{items.map(renderLayerRow)}</div>;
            }
            const isAbActive = artboard.id === activeArtboardId;
            const isCollapsed = !!collapsedArtboards[artboard.id];
            return (
              <div key={artboard.id} className="space-y-1.5">
                <div
                  onClick={() => onSelectArtboard?.(artboard.id)}
                  className={`rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer ${
                    isAbActive ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCollapsedArtboards((prev) => ({
                          ...prev,
                          [artboard.id]: !prev[artboard.id],
                        }));
                      }}
                      className="p-0.5 cursor-pointer"
                      aria-label="Toggle artboard layers"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                    <Frame className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-[11px] font-bold truncate">{artboard.name}</span>
                  </div>
                  <span className="text-[10px] font-mono-tabular text-[var(--text-muted)] shrink-0">
                    {items.length}
                  </span>
                </div>
                {!isCollapsed && (
                  <div className="pl-2 space-y-1.5 border-l border-[var(--border-hairline)] ml-2">
                    {items.length === 0 ? (
                      <div className="text-[10px] text-[var(--text-muted)] px-2 py-1">
                        Empty artboard
                      </div>
                    ) : (
                      <>
                        {items.slice(0, 120).map(renderLayerRow)}
                        {items.length > 120 && (
                          <div className="text-[10px] text-center text-[var(--text-muted)] py-1.5">
                            Showing top 120 of {items.length} layers (use filter above)
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
