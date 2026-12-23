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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BaseDatasource } from '../src'

class Source extends BaseDatasource {
  init(configuration: any) {
    super.init(configuration)
    if (this.pollingEnabled) this.startPolling(configuration.pollingInterval)
  }
  async getData() {}
  async getOriginalData() {}
  callEvent() {}
  destroy() {
    this.stopPolling()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a polled source', () => {
  it('says that it is the clock, and says nothing for a change', async () => {
    const source = new Source()
    const told = vi.fn()
    source.init({ pollingEnabled: true, pollingInterval: 1000 })
    source.subscribe(told)
    await vi.advanceTimersByTimeAsync(1000)
    expect(told).toHaveBeenLastCalledWith('poll')
    source.notify()
    expect(told).toHaveBeenLastCalledWith(undefined)
    source.destroy()
  })

  it('stops when it is configured again without polling', async () => {
    const source = new Source()
    const told = vi.fn()
    source.init({ pollingEnabled: true, pollingInterval: 1000 })
    source.subscribe(told)
    source.init({ pollingEnabled: false, pollingInterval: 1000 })
    await vi.advanceTimersByTimeAsync(5000)
    expect(told).not.toHaveBeenCalled()
  })
})
