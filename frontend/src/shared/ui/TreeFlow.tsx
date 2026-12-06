import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { Background, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { TextInput } from './fields'

export interface TreeNodeAction {
  id: string
  label: string
  tone?: 'default' | 'danger'
  onSelect: () => void
}

export interface TreeNodeData extends Record<string, unknown> {
  label: string
  subtitle?: string
  badge?: string
  tone?: 'accent' | 'neutral' | 'muted'
  editable?: boolean
  isCollapsed?: boolean
  canCollapse?: boolean
  actions?: TreeNodeAction[]
  isDropTarget?: boolean
  onOpenMenu?: (nodeId: string, x: number, y: number, actions: TreeNodeAction[]) => void
  onStartEdit?: (nodeId: string) => void
  editingNodeId?: string | null
  onCommitEdit?: (nodeId: string, value: string) => void
  onCancelEdit?: () => void
  onNodeKeyDown?: (e: KeyboardEvent<HTMLDivElement>, nodeId: string) => void
}

export type TreeFlowNode = Node<TreeNodeData, 'treeNode'>
export type TreeFlowEdge = Edge

function TreeCardNode({ id, data }: NodeProps<TreeFlowNode>) {
  const isEditing = data.editingNodeId === id
  const [draft, setDraft] = useState(data.label)

  const handleStartEdit = (e: MouseEvent) => {
    if (!data.editable) return
    e.stopPropagation()
    setDraft(data.label)
    data.onStartEdit?.(id)
  }

  const commit = () => {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== data.label) {
      data.onCommitEdit?.(id, trimmed)
    } else {
      data.onCancelEdit?.()
    }
  }

  const tone = data.isDropTarget
    ? 'border-accent bg-accent-soft ring-2 ring-accent'
    : data.tone === 'accent'
      ? 'border-accent bg-accent-soft/50'
      : data.tone === 'muted'
        ? 'border-line bg-surface-2 opacity-75'
        : 'border-line bg-surface'

  return (
    <div
      tabIndex={0}
      data-node-id={id}
      onKeyDown={(e) => {
        if (isEditing) return
        data.onNodeKeyDown?.(e, id)
      }}
      onContextMenu={(e) => {
        if (!data.actions?.length) return
        e.preventDefault()
        e.stopPropagation()
        data.onOpenMenu?.(id, e.clientX, e.clientY, data.actions)
      }}
      className={`group relative min-w-44 max-w-60 rounded-xl border px-3.5 py-2.5 text-left shadow-xs transition-shadow focus-visible:outline-2 focus-visible:outline-focus focus-visible:ring-2 focus-visible:ring-accent ${tone}`}
    >
      <Handle type="target" position={Position.Left} className="bg-line-strong!" />
      <div className="flex items-center justify-between gap-2">
        {isEditing ? (
          <div className="nodrag nopan min-w-0 flex-1" onClick={(e) => e.stopPropagation()}>
            <TextInput
              label={<span className="sr-only">Rename {data.label}</span>}
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commit()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  setDraft(data.label)
                  data.onCancelEdit?.()
                }
              }}
            />
          </div>
        ) : (
          <span
            onDoubleClick={handleStartEdit}
            title={data.editable ? 'Double-click to rename' : undefined}
            className="truncate font-display text-sm font-semibold text-fg"
          >
            {data.label}
          </span>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {data.badge && (
            <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted ring-1 ring-line">
              {data.badge}
            </span>
          )}
          {data.actions && data.actions.length > 0 && (
            <button
              type="button"
              aria-label={`Actions for ${data.label}`}
              onClick={(e) => {
                e.stopPropagation()
                const rect = e.currentTarget.getBoundingClientRect()
                data.onOpenMenu?.(id, rect.right, rect.bottom + 4, data.actions ?? [])
              }}
              className="nodrag inline-flex h-6 w-6 items-center justify-center rounded text-xs font-bold text-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-surface-2 hover:text-fg"
            >
              ⋮
            </button>
          )}
        </div>
      </div>
      {data.subtitle && <p className="mt-0.5 truncate text-xs text-muted">{data.subtitle}</p>}
      <Handle type="source" position={Position.Right} className="bg-line-strong!" />
    </div>
  )
}

const NODE_TYPES = { treeNode: TreeCardNode }

function ZoomCluster() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  return (
    <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg border border-line bg-surface p-1 shadow-xs">
      <button
        type="button"
        aria-label="Zoom in"
        onClick={() => void zoomIn({ duration: 150 })}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sm font-semibold text-fg hover:bg-surface-2"
      >
        +
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        onClick={() => void zoomOut({ duration: 150 })}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sm font-semibold text-fg hover:bg-surface-2"
      >
        −
      </button>
      <button
        type="button"
        aria-label="Fit to view"
        onClick={() => void fitView({ padding: 0.2, duration: 200 })}
        className="inline-flex h-8 items-center justify-center rounded-md px-2.5 text-xs font-semibold text-fg hover:bg-surface-2"
      >
        Fit
      </button>
    </div>
  )
}

interface TreeFlowProps {
  nodes: TreeFlowNode[]
  edges: TreeFlowEdge[]
  empty?: string
  heightClassName?: string
  onSelectNode?: (id: string) => void
  onToggleNode?: (id: string) => void
  onRenameNode?: (id: string, value: string) => Promise<void> | void
  onReparentNode?: (draggedId: string, targetId: string) => Promise<void> | void
  canDropOn?: (draggedId: string, targetId: string) => boolean
}

function TreeFlowInner({
  nodes,
  edges,
  empty = 'Nothing to display.',
  heightClassName = 'h-[32rem]',
  onSelectNode,
  onToggleNode,
  onRenameNode,
  onReparentNode,
  canDropOn,
}: TreeFlowProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; actions: TreeNodeAction[] } | null>(null)

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null)
    }
    window.addEventListener('click', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const { parentById, childrenById, siblingsById } = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]))
    const parent = new Map<string, string>()
    const children = new Map<string, string[]>()
    for (const e of edges) {
      parent.set(e.target, e.source)
      const list = children.get(e.source) ?? []
      list.push(e.target)
      children.set(e.source, list)
    }
    for (const [k, list] of children) {
      list.sort((a, b) => (nodeMap.get(a)?.position.y ?? 0) - (nodeMap.get(b)?.position.y ?? 0))
      children.set(k, list)
    }
    const roots = nodes
      .filter((n) => !parent.has(n.id))
      .sort((a, b) => a.position.y - b.position.y)
      .map((n) => n.id)
    const siblings = new Map<string, string[]>()
    for (const n of nodes) {
      const p = parent.get(n.id)
      siblings.set(n.id, p ? (children.get(p) ?? []) : roots)
    }
    return { parentById: parent, childrenById: children, siblingsById: siblings }
  }, [nodes, edges])

  const focusNode = useCallback((id: string) => {
    const el = containerRef.current?.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`)
    el?.focus()
  }, [])

  const handleNodeKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>, nodeId: string) => {
      const node = nodes.find((n) => n.id === nodeId)
      if (!node) return
      if (e.key === 'Enter') {
        e.preventDefault()
        onSelectNode?.(nodeId)
        return
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        const sibs = siblingsById.get(nodeId) ?? []
        const idx = sibs.indexOf(nodeId)
        const next = e.key === 'ArrowUp' ? sibs[idx - 1] : sibs[idx + 1]
        if (next) focusNode(next)
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (node.data.isCollapsed) {
          onToggleNode?.(nodeId)
        } else {
          const firstChild = childrenById.get(nodeId)?.[0]
          if (firstChild) focusNode(firstChild)
        }
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const kids = childrenById.get(nodeId)
        if (node.data.canCollapse && !node.data.isCollapsed && kids && kids.length > 0) {
          onToggleNode?.(nodeId)
        } else {
          const p = parentById.get(nodeId)
          if (p) focusNode(p)
        }
      }
    },
    [nodes, siblingsById, childrenById, parentById, focusNode, onSelectNode, onToggleNode],
  )

  const handleOpenMenu = useCallback((_nodeId: string, x: number, y: number, actions: TreeNodeAction[]) => {
    setMenu({ x, y, actions })
  }, [])

  const handleCommitEdit = useCallback(
    (nodeId: string, value: string) => {
      setEditingId(null)
      void onRenameNode?.(nodeId, value)
    },
    [onRenameNode],
  )

  const enrichedNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          isDropTarget: dropTargetId === n.id,
          editingNodeId: editingId,
          onOpenMenu: handleOpenMenu,
          onStartEdit: setEditingId,
          onCommitEdit: handleCommitEdit,
          onCancelEdit: () => setEditingId(null),
          onNodeKeyDown: handleNodeKeyDown,
        },
      })),
    [nodes, dropTargetId, editingId, handleOpenMenu, handleCommitEdit, handleNodeKeyDown],
  )

  const findDropTarget = useCallback(
    (dragged: TreeFlowNode): string | null => {
      if (!onReparentNode) return null
      const cx = dragged.position.x + 100
      const cy = dragged.position.y + 32
      for (const candidate of nodes) {
        if (candidate.id === dragged.id) continue
        if (canDropOn && !canDropOn(dragged.id, candidate.id)) continue
        const withinX = cx >= candidate.position.x - 20 && cx <= candidate.position.x + 240
        const withinY = cy >= candidate.position.y - 16 && cy <= candidate.position.y + 84
        if (withinX && withinY) return candidate.id
      }
      return null
    },
    [nodes, onReparentNode, canDropOn],
  )

  if (nodes.length === 0) {
    return <p className="px-6 py-10 text-center text-sm text-muted">{empty}</p>
  }

  return (
    <div ref={containerRef} className={`relative w-full border-t border-line bg-bg ${heightClassName}`}>
      <ReactFlow
        className="light"
        nodes={enrichedNodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodeClick={onSelectNode ? (_, node) => onSelectNode(node.id) : undefined}
        onNodeDrag={(_, node) => setDropTargetId(findDropTarget(node))}
        onNodeDragStop={(_, node) => {
          const target = findDropTarget(node)
          setDropTargetId(null)
          if (target) void onReparentNode?.(node.id, target)
        }}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={Boolean(onReparentNode)}
        nodesConnectable={false}
        zoomOnScroll
        panOnDrag
        proOptions={{ hideAttribution: true }}
        style={
          {
            backgroundColor: 'var(--bg)',
            '--xy-background-color': 'var(--bg)',
            '--xy-edge-stroke': 'var(--line-strong)',
          } as CSSProperties
        }
      >
        <Background gap={20} size={1} color="var(--line)" />
        <ZoomCluster />
      </ReactFlow>

      {menu && (
        <div
          role="menu"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 min-w-36 rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          {menu.actions.map((act) => (
            <button
              key={act.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                act.onSelect()
              }}
              className={`block w-full rounded-md px-3 py-1.5 text-left text-sm font-medium hover:bg-surface-2 ${
                act.tone === 'danger' ? 'text-danger' : 'text-fg'
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Interactive node-and-edge hierarchy canvas (@xyflow/react).
 * Supports keyboard navigation, context menus, drag-to-reparent, inline rename, and zoom/pan.
 */
export function TreeFlow(props: TreeFlowProps) {
  return (
    <ReactFlowProvider>
      <TreeFlowInner {...props} />
    </ReactFlowProvider>
  )
}
