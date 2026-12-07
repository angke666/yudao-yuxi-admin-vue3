import React from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ReactFlowProvider } from '@xyflow/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DropdownProvider } from '@/pages/agent/canvas/context'
import { OwnerTenantIdContext } from '@/pages/agent/context'
import AgentCanvas from '@/pages/agent/canvas'
import useGraphStore from '@/pages/agent/store'
import { dslToGraph, graphToDsl } from '@/pages/agent/utils/dsl-bridge'
import i18n from '@/locales/config'
import type { DSL } from '@/interfaces/database/agent'
import { bindCatalog, type NodePreview } from './transport'
import '@xyflow/react/dist/style.css'
import './upstream-style.css'

interface EditorData {
  code: string
  title: string
  dsl: DSL
  preview: NodePreview
  signal?: AbortSignal
  styleUrl: string
  readOnly: boolean
  resources: Record<string, unknown>
}

let active = false

export async function mount(host: HTMLElement, data: EditorData) {
  if (active) throw new Error('请先关闭另一个画布')
  active = true
  const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' })
  const sheet = document.createElement('link')
  sheet.rel = 'stylesheet'
  const styled = new Promise<void>((ok, fail) => {
    if (data.signal?.aborted) {
      fail(new Error('工作流已关闭'))
      return
    }
    data.signal?.addEventListener('abort', () => fail(new Error('工作流已关闭')), { once: true })
    sheet.onload = () => ok()
    sheet.onerror = () => fail(new Error('无法载入官方编辑器样式'))
  })
  sheet.href = data.styleUrl
  const style = document.createElement('style')
  style.textContent =
    ':host{display:block;height:100%;min-height:320px}.surface{position:relative;height:100%;width:100%;overflow:hidden;background:#f8fafc;color:#1f2937}.surface>div{height:100%}.react-flow{height:100%;width:100%}'
  const surface = document.createElement('div')
  surface.className = 'surface light'
  const portals = document.createElement('div')
  portals.className = 'light'
  shadow.replaceChildren(sheet, style, surface, portals)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } }
  })
  const root = createRoot(surface)
  let closed = false
  function destroy() {
    if (closed) return
    closed = true
    root.unmount()
    client.clear()
    bindCatalog(null)
    useGraphStore.setState(useGraphStore.getInitialState(), true)
    shadow.replaceChildren()
    active = false
  }
  try {
    await Promise.all([styled, i18n.changeLanguage('zh-Hans')])
    const graph = dslToGraph(data.dsl)
    useGraphStore.setState(useGraphStore.getInitialState(), true)
    useGraphStore.getState().setNodes(graph.nodes)
    useGraphStore.getState().setEdges(graph.edges)
    bindCatalog({
      code: data.code,
      title: data.title,
      dsl: data.dsl,
      resources: data.resources,
      preview: data.preview,
      portals
    })
    root.render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <MemoryRouter initialEntries={['/agent/' + encodeURIComponent(data.code)]}>
            <Routes>
              <Route
                path="/agent/:id"
                element={
                  <OwnerTenantIdContext.Provider value={undefined}>
                    <ReactFlowProvider>
                      <DropdownProvider>
                        <AgentCanvas readOnly={data.readOnly} />
                      </DropdownProvider>
                    </ReactFlowProvider>
                  </OwnerTenantIdContext.Provider>
                }
              />
            </Routes>
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>
    )
    return {
      getDraft: () => {
        const { nodes, edges } = useGraphStore.getState()
        const draft = structuredClone(graphToDsl(nodes, edges, data.dsl))
        for (const node of draft.graph?.nodes ?? []) {
          for (const key of [
            'selected',
            'dragging',
            'measured',
            'resizing',
            'positionAbsolute',
            'handleBounds'
          ])
            Reflect.deleteProperty(node, key)
        }
        for (const edge of draft.graph?.edges ?? []) Reflect.deleteProperty(edge, 'selected')
        return draft
      },
      destroy
    }
  } catch (error) {
    destroy()
    throw error
  }
}
