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

import { describe, expect, it, vi } from 'vitest'
import { ConstantVariable, VariableWrapper } from '../index'

function constant(value: string) {
  const variable = new ConstantVariable()
  variable.init('colour', { value } as any)
  return variable
}

describe('a setting bound to a variable that is saved anew', () => {
  it('takes the saved value and follows the new object from then on', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const old = constant('red')
    const setting = new VariableWrapper<string>()
    setting.setTo(old)
    const saved = constant('green')
    old.succeedBy(saved)
    expect(setting.value).toBe('green')
    saved.value = 'blue'
    expect(setting.value).toBe('blue')
    expect(setting.variable).toBe('colour')
    vi.restoreAllMocks()
  })

  it('stays with the variable it was bound to last', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const first = constant('red')
    const second = constant('green')
    const setting = new VariableWrapper<string>()
    setting.setTo(first)
    setting.setTo(second)
    first.value = 'black'
    first.succeedBy(constant('white'))
    expect(setting.value).toBe('green')
    vi.restoreAllMocks()
  })
})
