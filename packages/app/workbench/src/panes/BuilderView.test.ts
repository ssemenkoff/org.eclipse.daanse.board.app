/*********************************************************************
 * Copyright (c) 2026 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
 **********************************************************************/

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref, shallowRef } from 'vue'
import { emptyMetadata } from '../state/metadata'
import { WORKBENCH } from '../state/workbench'

/* The real edits on a model written by hand: the package's index brings a language server along. */
let model: any = null
vi.mock('org.eclipse.daanse.board.app.lib.lsp.lang.mdx', async () => ({
  ...(await vi.importActual<any>('../../../../lib/lsp/lang/mdx/src/mdx-select-model')),
  readDocument: () => model,
}))
const { default: BuilderView } = await import('./BuilderView.vue')

const i18n = { language: 'en', t: (key: string) => key }
const TEXT = 'SELECT {[Measures].[Unit Sales]} ON COLUMNS FROM [Sales] WHERE ([Gender].[F])'

const span = (text: string) => ({ from: TEXT.indexOf(text), to: TEXT.indexOf(text) + text.length, text })
const set = (shape: string, expression: string, items: string[]) => ({ shape, expression: span(expression), items: items.map(span) })

beforeEach(() => {
  const axis = { ...set('set', '{[Measures].[Unit Sales]}', ['[Measures].[Unit Sales]']), name: 'COLUMNS', nonEmpty: false, clause: span('{[Measures].[Unit Sales]} ON COLUMNS') }
  model = { span: span(TEXT), with: [], axes: [axis], from: span('[Sales]'), slicer: set('tuple', '([Gender].[F])', ['[Gender].[F]']) }
})

function mountBuilder() {
  const applied: string[] = []
  const text = ref(TEXT)
  const editor = {
    session: { ast: shallowRef({ root: {}, parserErrors: 0 }), astStale: ref(false), refreshAst: async () => undefined },
    ready: ref(true),
    control: ref({
      select() {},
      applyEdits: (edits: any[]) =>
        applied.push([...edits].sort((a, b) => b.from - a.from).reduce((acc, e) => acc.slice(0, e.from) + e.insert + acc.slice(e.to), TEXT)),
    }),
  }
  const activeTab = ref({ get text() { return text.value } })
  const metadata = shallowRef({ ...emptyMetadata(), hierarchies: [{ HIERARCHY_UNIQUE_NAME: '[Measures]' }, { HIERARCHY_UNIQUE_NAME: '[Gender]' }] })
  const view = mount(BuilderView, {
    props: { editor: editor as any },
    global: { provide: { i18n, [WORKBENCH as symbol]: { activeTab, metadata } }, stubs: { WithEditor: true } },
  })
  return { view, applied, text }
}

/* What a drag carries, by its type. */
const carrying = (data: Record<string, string>) => ({ dataTransfer: { getData: (type: string) => data[type] ?? '', setData() {} } })

describe('the builder', () => {
  it('takes WHERE away with its last member when that moves to an axis', async () => {
    const { view, applied } = mountBuilder()
    const chip = JSON.stringify({ zone: { level: 0, kind: 'slicer', index: 0 }, item: 0 })
    await view.find('.zone').trigger('drop', carrying({ 'application/x-mdx-chip': chip }))
    expect(applied).toHaveLength(1)
    expect(applied[0]).not.toContain('WHERE')
    expect(applied[0]).toContain('[Gender].[F]')
  })

  it('adds nothing after Escape, though the field loses the focus', async () => {
    const { view, applied } = mountBuilder()
    await view.find('.zone__add').trigger('click')
    const input = view.find('.zone__input')
    await input.setValue('[Measures].[Store Sales]')
    const field = input.element
    input.trigger('keydown', { key: 'Escape' })
    field.dispatchEvent(new Event('blur'))
    await flushPromises()
    expect(applied).toEqual([])
  })

  it('stops asking set or cross when the statement changed meanwhile', async () => {
    model.axes[0] = { ...model.axes[0], shape: 'expression', items: [] }
    const { view, text } = mountBuilder()
    await view.find('.zone').trigger('drop', carrying({ 'text/plain': '[Measures].[Store Sales]' }))
    expect(view.text()).toContain('Builder.asSet')
    text.value = 'SELECT {} ON 0 FROM [Warehouse]'
    await nextTick()
    expect(view.text()).not.toContain('Builder.asSet')
  })
})
