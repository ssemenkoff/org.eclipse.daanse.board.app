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
import { effectScope, nextTick } from 'vue'
import { MIN_PANE, fitted, resized, usePaneSizes } from './layout'

const sizes = { left: 280, right: 400, bottom: 260, inspector: 220 }

describe('the panes', () => {
  it('stop where the edge would leave the editor no room', () => {
    expect(resized(sizes, 'left', 5000, 1440, 900)).toBe(1440 - 400 - 2 * MIN_PANE)
    expect(resized(sizes, 'right', 5000, 1440, 900)).toBe(1440 - 280 - 2 * MIN_PANE)
    expect(resized(sizes, 'bottom', 5000, 1440, 900)).toBe(900 - 2 * MIN_PANE)
    expect(resized(sizes, 'left', -5000, 1440, 900)).toBe(MIN_PANE)
    expect(resized(sizes, 'left', 30, 1440, 900)).toBe(310)
  })

  it('fit a window smaller than the one they were sized in', () => {
    const small = fitted({ left: 1500, right: 1500, bottom: 2000, inspector: 2000 }, 1024, 700)
    expect(small.left + small.right).toBeLessThanOrEqual(1024 - 2 * MIN_PANE)
    expect(small.bottom).toBe(700 - 2 * MIN_PANE)
  })

  it('come from the storage within reach, and follow the window', async () => {
    localStorage.setItem('daanse.workbench.layout', JSON.stringify({ bottom: 5000 }))
    const scope = effectScope()
    const used = scope.run(() => usePaneSizes())!
    expect(used.bottom).toBe(window.innerHeight - 2 * MIN_PANE)
    const before = window.innerHeight
    window.innerHeight = 500
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(used.bottom).toBe(500 - 2 * MIN_PANE)
    window.innerHeight = before
    scope.stop()
    localStorage.clear()
  })
})
