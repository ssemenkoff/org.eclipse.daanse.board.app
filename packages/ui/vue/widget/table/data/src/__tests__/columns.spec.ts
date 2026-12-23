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
import { columnsOf } from '../columns'

describe('the columns of an answer', () => {
  it('stand in its order, the years too', () => {
    const items = [{ Caption: 'Drink', 1998: 1, 1997: 2 }]
    expect(columnsOf({ headers: ['Caption', '1998', '1997'], items })).toEqual(['Caption', '1998', '1997'])
  })

  it('hold one the first row lacks, as rows joined from two sources do', () => {
    const items = [{ Caption: 'Drink', Units: 1 }, { Caption: 'Food', Units: 2, Sales: 3 }]
    expect(columnsOf({ headers: ['Caption', 'Units', 'Sales'], items })).toEqual(['Caption', 'Units', 'Sales'])
  })

  it('are the keys of the rows where the answer names none', () => {
    expect(columnsOf({ items: [{ b: 1, a: 2 }] })).toEqual(['b', 'a'])
    expect(columnsOf(null)).toEqual([])
  })
})
