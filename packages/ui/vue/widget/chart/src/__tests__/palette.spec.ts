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
import { isRound, sliceColours } from '../palette'

describe('a chart of slices without a palette', () => {
  it('gives every slice a colour of its own', () => {
    expect(new Set(sliceColours('pie', '#4e79a7', 4)).size).toBe(4)
  })

  it('leaves the colours a source gives per slice, and the bars', () => {
    expect(sliceColours('doughnut', ['#111', '#222'], 2)).toBeUndefined()
    expect(sliceColours('bar', '#4e79a7', 4)).toBeUndefined()
  })

  it('knows which types have no x and y', () => {
    expect(['bar', 'line', 'pie', 'doughnut', 'polarArea', 'radar'].filter(isRound)).toEqual(['pie', 'doughnut', 'polarArea', 'radar'])
  })
})
