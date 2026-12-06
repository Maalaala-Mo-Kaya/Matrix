import type { CSSProperties } from 'react'
import { Background, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

export interface TreeNodeData extends Record<string, unknown> {
  label: string
  subtitle?: string
  badge?: string
  tone?: 'accent' | 'neutral' | 'muted'
}

export type TreeFlowNode = Node<TreeNodeData, 'treeNode'>
export type TreeFlowEdge = Edge

function TreeCardNode({ data }: NodeProps<TreeFlowNode>) {
  const tone =
    data.tone === 'accent'
      ? 'border-accent bg-accent-soft/50'
      : data.tone === 'muted'
        ? 'border-line bg-surface-2 opacity-75'
        : 'border-line bg-surface'

  return (
    <div className={`min-w-44 max-w-60 rounded-xl border px-3.5 py-2.5 text-left shadow-xs ${tone}`}>
      <Handle type="target" position={Position.Left} className="bg-line-strong!" />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-display text-sm font-semibold text-fg">{data.label}</span>
        {data.badge && (
          <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted ring-1 ring-line">
            {data.badge}
          </span>
        )}
      </div>
      {data.subtitle && <p className="mt-0.5 truncate text-xs text-muted">{data.subtitle}</p>}
      <Handle type="source" position={Position.Right} className="bg-line-strong!" />
    </div>
  )
}

const NODE_TYPES = { treeNode: TreeCardNode }

interface TreeFlowProps {
  nodes: TreeFlowNode[]
  edges: TreeFlowEdge[]
  empty?: string
  heightClassName?: string
  onSelectNode?: (id: string) => void
}

/**
 * Interactive node-and-edge hierarchy canvas (@xyflow/react).
 * Styled with the app's light theme tokens; supports pan, zoom, and node click.
 */
export function TreeFlow({ nodes, edges, empty = 'Nothing to display.', heightClassName = 'h-[32rem]', onSelectNode }: TreeFlowProps) {
  if (nodes.length === 0) {
    return <p className="px-6 py-10 text-center text-sm text-muted">{empty}</p>
  }

  return (
    <div className={`w-full border-t border-line bg-bg ${heightClassName}`}>
      <ReactFlow
        className="light"
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodeClick={onSelectNode ? (_, node) => onSelectNode(node.id) : undefined}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
        style={
          {
            backgroundColor: 'var(--bg)',
            '--xy-background-color': 'var(--bg)',
            '--xy-controls-button-background-color': 'var(--surface)',
            '--xy-controls-button-background-color-hover': 'var(--surface-2)',
            '--xy-controls-button-color': 'var(--fg)',
            '--xy-controls-button-border-color': 'var(--line)',
            '--xy-edge-stroke': 'var(--line-strong)',
          } as CSSProperties
        }
      >
        <Background gap={20} size={1} color="var(--line)" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}
