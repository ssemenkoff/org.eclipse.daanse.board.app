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

/**
 * A setting changed in the overlay, followed to the widget on the board.
 *
 * Composed the way EditReport composes it: one widget, the wrapper that
 * draws it on the board, and - once its settings are opened - the overlay
 * with a second wrapper as its preview, both handed the same Widget. The
 * widget is the pivot table with a stored board's settings: a plain object,
 * which is what legacyWorkspace puts into Widget.config.
 *
 * The view chosen there used to reach neither the preview nor the board
 * until the board was remounted.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, effectScope, h, ref } from 'vue'
import { config as testing, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { TinyEmitter } from 'tiny-emitter'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import { pivotSlice, slicesOf } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import {
  DatasourceImpl,
  PageImpl,
  WidgetImpl,
  WorkspaceFactory, WorkspaceImpl,
  identifier as WORKSPACE,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { identifier as WIDGETS } from 'org.eclipse.daanse.board.app.lib.api.widget'
import { useEObject, useHistory } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { WidgetWrapper } from 'org.eclipse.daanse.board.app.ui.vue.widget.wrapper'
import { DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { ComposablesPackage } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { EventsPackage } from '../../../../../lib/api/events/src/gen/EventsPackage'
import { PivotTablePackage } from '../../../../../ui/vue/widget/table/pivot/src/gen/PivotTablePackage'
import PivotTableWidget from '../../../../../ui/vue/widget/table/pivot/src/PivotTableWidget.vue'
import PivotTableWidgetSettings from '../../../../../ui/vue/widget/table/pivot/src/PivotTableWidgetSettings.vue'
import { i18n, metadata, salesCellset } from '../../../../../ui/vue/widget/table/pivot/src/navigation/testing'
import WidgetSettingsOverlay from './WidgetSettingsOverlay.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: {} }), useRouter: () => ({ push() {} }) }))

// As the bundles do on load: the packages the widget's model builds on, then its own.
void EventsPackage.eINSTANCE
void ComposablesPackage.eINSTANCE
void PivotTablePackage.eINSTANCE

testing.global.provide = { ...testing.global.provide, i18n }

const DATASOURCES = Symbol.for('DatasourceRepository')
const VARIABLES = Symbol.for('VariableRepository')

const cellset = salesCellset()
const params = { rows: [{}], columns: [{}], measures: [], properties: [], showRowsProperties: false, showColumnsProperties: false }
const answer = () => ({
  ...pivotSlice(cellset, slicesOf(cellset)[0], params),
  cellset,
  sliceParams: params,
  axisMetadata: metadata,
  tableState: { rowsExpandedMembers: [], columnsExpandedMembers: [] },
})

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never
})

let mounted: VueWrapper | undefined
afterEach(() => {
  try {
    mounted?.unmount()
  } catch {
    // A test that failed half-way may have left nothing to unmount
  }
  mounted = undefined
  document.body.innerHTML = ''
})

function mountBoard(workspace = new WorkspaceImpl(), sourceOf?: (uid: string) => unknown) {
  const widget = new WidgetImpl()
  widget.uid = 'pivot-1'
  widget.type = 'PivotTableWidget'
  // As a stored board arrives: its settings plain, its frame empty.
  widget.config = { datasourceId: 'ds' }
  widget.wrapperConfig = {}

  const registered = {
    PivotTableWidget: {
      type: 'PivotTableWidget',
      name: 'PivotTable',
      component: PivotTableWidget,
      settingsComponent: PivotTableWidgetSettings,
    },
  }
  const datasource = { getData: async () => answer(), subscribe() {}, unsubscribe() {} }

  const open = ref(false)
  const Board = defineComponent({
    setup() {
      // As EditReport holds the widget it edits.
      const editing = useEObject(() => (open.value ? widget : undefined))
      return () => [
        h('div', { class: 'board' }, [h(WidgetWrapper, { widget, editEnabled: false })]),
        open.value && editing.value
          ? h(
              WidgetSettingsOverlay,
              {
                modelValue: editing.value,
                'onUpdate:modelValue': () => {},
                onClose: () => (open.value = false),
              },
              { preview: () => h(WidgetWrapper, { widget: editing.value, editEnabled: false }) },
            )
          : null,
      ]
    },
  })

  mounted = mount(Board, {
    attachTo: document.body,
    global: {
      provide: {
        [WORKSPACE as symbol]: workspace,
        [WIDGETS as symbol]: {
          getAllWidgets: () => registered,
          getWidget: (type: string) => registered[type as keyof typeof registered],
          onChange: () => () => {},
        },
        [DATASOURCES as symbol]: { getDatasource: sourceOf ?? (() => datasource) },
        [VARIABLES as symbol]: { getVariable: () => null, getVariables: () => [], getAllVariables: () => [] },
        [identifiers.TINY_EMITTER as symbol]: new TinyEmitter(),
      },
    },
  })
  return { open, widget }
}

const selectedMode = (root: Element) =>
  root.querySelector('.navigator__mode[aria-selected="true"]')?.textContent?.trim()

describe('the pivot view chosen in the widget settings', () => {
  it('reaches the preview at once and the board on Done', async () => {
    const { open } = mountBoard()
    await flushPromises()
    const board = document.querySelector('.board')!
    expect(selectedMode(board)).toBe('Standard')

    open.value = true
    await flushPromises()
    const overlay = document.querySelector('.overlay')!
    const preview = overlay.querySelector('.preview')!
    expect(selectedMode(preview)).toBe('Standard')

    // The "View" select of the hand-written settings, as a click would set it.
    const settings = mounted!.findComponent(PivotTableWidgetSettings)
    const view = settings
      .findAllComponents(DSelect)
      .find((select) => select.props('label') === 'Settings.navigation.mode' || select.props('label') === 'View')!
    view.vm.$emit('update:modelValue', 'map')
    await flushPromises()
    expect(selectedMode(preview)).toBe('Map')

    const done = [...overlay.querySelectorAll('.foot button')].at(-1) as HTMLButtonElement
    done.click()
    await flushPromises()

    expect(document.querySelector('.overlay')).toBeNull()
    expect(selectedMode(board)).toBe('Map')
    expect(board.querySelector('.map__table')).not.toBeNull()
  })

  it('is put back on Discard, on the board as in the settings', async () => {
    const { open, widget } = mountBoard()
    await flushPromises()
    open.value = true
    await flushPromises()

    const settings = mounted!.findComponent(PivotTableWidgetSettings)
    const view = settings
      .findAllComponents(DSelect)
      .find((select) => select.props('label') === 'Settings.navigation.mode' || select.props('label') === 'View')!
    view.vm.$emit('update:modelValue', 'compare')
    await flushPromises()

    const discard = [...document.querySelectorAll('.overlay .foot button')].at(-2) as HTMLButtonElement
    discard.click()
    await flushPromises()

    expect((widget.config as { mode?: string }).mode).toBe('standard')
    expect(selectedMode(document.querySelector('.board')!)).toBe('Standard')
  })
})

describe('a visit to the widget settings', () => {
  const press = async (at: number) => {
    ;([...document.querySelectorAll('.overlay .foot button')].at(at) as HTMLButtonElement).click()
    await flushPromises()
  }

  async function edited() {
    const { open, widget } = mountBoard()
    const page = new PageImpl()
    page.widgets.add(widget)
    const scope = effectScope()
    const history = scope.run(() => useHistory(() => page))!
    await flushPromises()
    const visit = async (change: (settings: any) => void, button = -1) => {
      open.value = true
      await flushPromises()
      change(widget.config)
      await press(button)
    }
    return { widget, history, visit, settings: () => widget.config as any, stop: () => scope.stop() }
  }

  it('is one step of its own, taken back and put forward', async () => {
    const { history, visit, settings, stop } = await edited()
    await visit((held) => (held.mode = 'map'))
    await visit((held) => {
      held.mode = 'compare'
      held.headerBackgroundColor.value = '#123456'
    })
    expect(history.undoLabel.value).toBe('shell:WidgetSettings.changed')

    history.undo()
    expect([settings().mode, settings().headerBackgroundColor.value === '#123456']).toEqual(['map', false])
    history.undo()
    expect(settings().mode).toBe('standard')
    expect(history.canUndo.value).toBe(false)

    history.redo()
    history.redo()
    expect([settings().mode, settings().headerBackgroundColor.value]).toEqual(['compare', '#123456'])
    stop()
  })

  it('leaves no step where nothing changed, or all of it was discarded', async () => {
    const { history, visit, stop } = await edited()
    await visit(() => {})
    await visit(() => {})
    await visit((held) => (held.mode = 'map'), -2)
    expect(history.canUndo.value).toBe(false)
    stop()
  })

  it('leaves a setting on its variable when another one is discarded', async () => {
    const { visit, settings, stop } = await edited()
    await visit(() => {})
    const colour = { name: 'c1', value: '#111111', subscribe() {} }
    settings().headerBackgroundColor.setTo(colour)
    await visit((held) => (held.mode = 'map'), -2)
    expect(settings().headerBackgroundColor).toMatchObject({ variable: 'c1', reference: colour })
    await visit((held) => (held.headerBackgroundColor.value = '#222222'), -2)
    expect(settings().headerBackgroundColor).toMatchObject({ variable: 'c1', value: '#111111' })
    stop()
  })
})

describe('a rule added and edited in the widget settings', () => {
  const add = async () => {
    const section = [...document.querySelectorAll('.overlay [data-section-id="conditional"]')].at(0)!
    ;(section.querySelector('.level-header button') as HTMLButtonElement).click()
    await flushPromises()
    return section
  }
  const press = async (at: number) => {
    ;([...document.querySelectorAll('.overlay .foot button')].at(at) as HTMLButtonElement).click()
    await flushPromises()
  }

  it('is listed at once, with the colours the model gives a rule', async () => {
    const { open, widget } = mountBoard()
    open.value = true
    await flushPromises()
    const section = await add()
    // Was: "no rules yet" until the settings were opened again.
    expect(section.querySelectorAll('.level-card')).toHaveLength(1)
    const rule = (widget.config as any).conditionalFormats.get(0)
    expect(rule.backgroundColor.value).toBe('#ffcccc')
  })

  it('is as it was before after Discard, not only still there', async () => {
    const { open, widget } = mountBoard()
    open.value = true
    await flushPromises()
    await add()
    await press(-1)

    const rule = (widget.config as any).conditionalFormats.get(0)
    open.value = true
    await flushPromises()
    rule.value1 = '500'
    rule.backgroundColor.value = '#123456'
    await add()
    await press(-2)

    const rules = (widget.config as any).conditionalFormats
    expect(rules.size()).toBe(1)
    expect([rules.get(0).value1, rules.get(0).backgroundColor.value]).toEqual(['0', '#ffcccc'])
  })
})

describe('the data source chosen in the widget settings', () => {
  it('stands in the select and is counted on its tab at once, not only when the settings are opened again', async () => {
    const workspace = new WorkspaceImpl()
    const source = new DatasourceImpl()
    source.uid = 'ds'
    source.name = 'Sales by month'
    workspace.datasources.add(source)
    const { open, widget } = mountBoard(workspace)
    widget.config = {}
    open.value = true
    await flushPromises()

    const data = [...document.querySelectorAll('.overlay .tab')].find((tab) => /\d$/.test(tab.textContent!.trim())) as HTMLElement
    expect(data.textContent).toMatch(/0\s*$/)
    data.click()
    await flushPromises()
    const select = mounted!.findAllComponents(DSelect).find((each) => each.props('clearable') && each.element.closest('.fields'))!
    select.vm.$emit('update:modelValue', 'ds')
    await flushPromises()

    expect(widget.datasource).toBe(source)
    expect(select.props('modelValue')).toBe('ds')
    expect(data.textContent).toMatch(/1\s*$/)
  })
})

describe('Discard after a change in the Data tab', () => {
  it('puts back the source and the part of its answer', async () => {
    const workspace = new WorkspaceImpl()
    const [before, after] = ['a', 'b'].map(uid => {
      const source = new DatasourceImpl()
      source.uid = source.name = uid
      workspace.datasources.add(source)
      return source
    })
    const { open, widget } = mountBoard(workspace)
    widget.config = {}
    widget.datasource = before
    const part = WorkspaceFactory.eINSTANCE.createDataSelection()
    part.path = 'readings'
    widget.selection = part
    open.value = true
    await flushPromises()

    widget.datasource = after
    widget.selection!.path = 'elsewhere'
    await flushPromises()
    ;([...document.querySelectorAll('.overlay .foot button')].at(-2) as HTMLButtonElement).click()
    await flushPromises()

    expect(widget.datasource).toBe(before)
    expect(widget.selection!.path).toBe('readings')
  })
})

describe('the query details in the widget settings', () => {
  const plain = { getData: async () => answer(), subscribe() {}, unsubscribe() {} }
  const running = (languages: string[]) => ({
    ...plain,
    queryLanguages: () => languages,
    queryDetails: () => [],
    onQueryDetails: () => () => {},
  })

  async function frameOf(sources: Record<string, unknown>) {
    const workspace = new WorkspaceImpl()
    const modelled = Object.keys(sources).map(uid => {
      const source = new DatasourceImpl()
      source.uid = source.name = uid
      workspace.datasources.add(source)
      return source
    })
    const { open, widget } = mountBoard(workspace, uid => sources[uid])
    widget.config = {}
    widget.datasource = modelled[0]
    open.value = true
    await flushPromises()
    const offered = () =>
      [...document.querySelectorAll('.overlay .fields label')].some(label => /showQueryDetails|query details/i.test(label.textContent!))
    return { widget, modelled, offered }
  }

  it('are offered for a source that runs MDX, before it has run any', async () => {
    const { offered } = await frameOf({ cube: running(['MDX']) })
    expect(offered()).toBe(true)
  })

  it('are not offered for one that runs none: a file, another language, a composer over them', async () => {
    for (const source of [plain, running(['SQL']), running([])]) {
      const { offered } = await frameOf({ other: source })
      expect(offered()).toBe(false)
      mounted!.unmount()
      mounted = undefined
    }
  })

  it('come and go with the source chosen, the setting itself kept', async () => {
    const { widget, modelled, offered } = await frameOf({ cube: running(['MDX']), file: plain })
    ;(widget.wrapperConfig as any).showQueryDetails.value = 'true'
    widget.datasource = modelled[1]
    await flushPromises()
    expect(offered()).toBe(false)
    expect((widget.wrapperConfig as any).showQueryDetails.value).toBe('true')
    widget.datasource = modelled[0]
    await flushPromises()
    expect(offered()).toBe(true)
  })
})
