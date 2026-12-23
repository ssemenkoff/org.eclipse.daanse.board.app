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

import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { identifier } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { useVariableRepository } from './useVariableRepository'

function variable(value: string) {
  let subscribers: (() => void)[] = []
  return {
    value,
    subscribers: () => subscribers.length,
    subscribe: (fn: () => void) => void subscribers.push(fn),
    unsubscribe: (fn: () => void) => void (subscribers = subscribers.filter(each => each !== fn)),
    set(next: string) {
      this.value = next
      subscribers.forEach(fn => fn())
    },
  }
}

describe('settings with {variables} in them', () => {
  it('each follow their own, also two that name the same one, and let go on unmount', async () => {
    const known: Record<string, ReturnType<typeof variable>> = { a: variable('red'), b: variable('1') }
    const Widget = defineComponent({
      setup() {
        const { wrapParameters } = useVariableRepository()
        const p = wrapParameters({ first: ref('{a}') as any, second: ref('{b}px') as any, third: ref('{a}!') as any })
        return () => h('div', `${p.first.value} ${p.second.value} ${p.third.value}`)
      },
    })
    const view = mount(Widget, { global: { provide: { [identifier as symbol]: { getVariable: (name: string) => known[name] } } } })
    expect(view.text()).toBe('red 1px red!')
    known.a.set('green')
    known.b.set('2')
    await nextTick()
    expect(view.text()).toBe('green 2px green!')
    known.a.set('blue')
    await nextTick()
    expect(view.text()).toBe('blue 2px blue!')
    view.unmount()
    expect(known.a.subscribers() + known.b.subscribers()).toBe(0)
  })
})
