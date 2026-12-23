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

// @vitest-environment jsdom
import { defineComponent, h, Suspense } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import FilterTreeView from './FilterTreeView.vue'

const member = (UName: string, LNum: string, children = 0, parent?: string) => ({
  Member: { UName, Caption: UName.match(/\[([^\]]*)\]$/)![1], LNum, DisplayInfo: children, PARENT_UNIQUE_NAME: parent },
})
const answer = (...Tuple: any[]) => ({ Body: { ExecuteResponse: { return: { root: { Axes: { Axis: [{ Tuples: { Tuple } }] } } } } } })

const ALL = '[Gender].[All]'
const getMDX = vi.fn(async (mdx: string) => {
  if (mdx.includes('Filter(')) return answer(member(ALL, '0', 2), member('[Gender].[F]', '1', 0, ALL))
  if (mdx.includes('PARENT_UNIQUE_NAME')) return answer(member(ALL, '0', 2), member('[Gender].[F]', '1', 0, ALL))
  if (mdx.includes('.Children')) return answer(member('[Gender].[F]', '1'), member('[Gender].[M]', '1'))
  return answer(member(ALL, '0', 2))
})
const api = { getMDX, getHierarchyLevels: async () => [] }

async function mountTree(filters: object) {
  const rootHierarchy = { item: { HIERARCHY_UNIQUE_NAME: '[Gender]', CUBE_NAME: 'Sales', CATALOG_NAME: 'FoodMart' }, filters }
  const wrapper = mount(
    defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(FilterTreeView as any, { rootHierarchy, api, catalog: 'FoodMart' }) }) }),
    { attachTo: document.body },
  )
  await flushPromises()
  return { wrapper, tree: wrapper.findComponent(FilterTreeView as any) as any }
}
const lastOf = (tree: any) => tree.emitted('set-selection').at(-1)[0]
const rowOf = (tree: any, caption: string) => tree.findAll('.member').find((m: any) => m.text().startsWith(caption))

describe('the filter tree', () => {
  it('opens a branch and shows what is under it', async () => {
    const { wrapper, tree } = await mountTree({ enabled: true, multipleChoise: true })
    expect(rowOf(tree, 'F')).toBeUndefined()
    await tree.find('.node__twist').trigger('click')
    await flushPromises()
    expect(rowOf(tree, 'F')).toBeTruthy()
    wrapper.unmount()
  })

  it('ticks and unticks a member, box and selection alike, with its level', async () => {
    const { wrapper, tree } = await mountTree({ enabled: true, multipleChoise: true })
    await tree.find('.node__twist').trigger('click')
    await flushPromises()
    const box = () => rowOf(tree, 'F').find('input[type="checkbox"]')
    await box().setValue(true)
    await flushPromises()
    expect(lastOf(tree).selectedItems).toMatchObject([{ UName: '[Gender].[F]', LNum: '1' }])
    expect(box().element.checked).toBe(true)
    await box().setValue(false)
    await flushPromises()
    expect(lastOf(tree).selectedItems).toEqual([])
    expect(box().element.checked).toBe(false)
    wrapper.unmount()
  })

  it('ticks whole what was ticked in part, and keeps no member beside its own parent', async () => {
    const F = { UName: '[Gender].[F]', LNum: '1' }
    const { wrapper, tree } = await mountTree({ enabled: true, multipleChoise: true, selectedItems: [F] })
    const box = () => rowOf(tree, 'All').find('input[type="checkbox"]').element as HTMLInputElement
    expect([box().checked, box().indeterminate]).toEqual([false, true])

    box().click()
    await flushPromises()
    expect(lastOf(tree)).toMatchObject({ selectAll: true, selectedItems: [], deselectedItems: [] })
    expect([box().checked, box().indeterminate]).toEqual([true, false])

    box().click()
    await flushPromises()
    expect(lastOf(tree)).toMatchObject({ selectAll: false, selectedItems: [], deselectedItems: [] })
    expect([box().checked, box().indeterminate]).toEqual([false, false])
    wrapper.unmount()
  })

  it('searches again when another level is chosen, and marks the closed parent of what was found', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const { wrapper, tree } = await mountTree({ enabled: true, multipleChoise: true })
    const field = () => tree.find('input[type="text"], input:not([type])')
    await field().setValue('Fe')
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    getMDX.mockClear()
    tree.findComponent(DSelect).vm.$emit('update:modelValue', '[Gender].[Gender]')
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    expect(getMDX.mock.calls.map(([mdx]) => mdx).join()).toContain('AddCalculatedMembers([Gender].[Gender].Members)')

    await rowOf(tree, 'F').find('input[type="checkbox"]').setValue(true)
    await field().setValue('')
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    await flushPromises()
    expect((rowOf(tree, 'All').find('input[type="checkbox"]').element as HTMLInputElement).indeterminate).toBe(true)
    wrapper.unmount()
  })

  it('searches without hanging, and keeps one selection for the results and the tree', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const { wrapper, tree } = await mountTree({ enabled: true, multipleChoise: true })
    await tree.find('input[type="text"], input:not([type])').setValue('Fe')
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    await flushPromises()
    expect(rowOf(tree, 'F')).toBeTruthy()
    await rowOf(tree, 'F').find('input[type="checkbox"]').setValue(true)
    await flushPromises()
    expect(lastOf(tree).selectedItems).toMatchObject([{ UName: '[Gender].[F]' }])
    wrapper.unmount()
  })
})
