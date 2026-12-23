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
import { composeTables } from '../compose'

const member = (path: string) => ({
  UName: path,
  Caption: path.match(/[^[\]]+(?=\]$)/)![0],
  __attrs: { Hierarchy: path.split('.')[0] },
})

function table(measure: string, rows: [string, unknown, string?][], more = {}) {
  return {
    headers: ['Caption', measure],
    items: rows.map(([caption, value]) => ({ Caption: caption, [measure]: value })),
    rowProperties: Object.fromEntries(rows.filter(row => row[2]).map(([caption, , path]) => [caption, member(path!)])),
    ...more,
  }
}

describe('tables composed on a column', () => {
  it('keep every column and every row, whichever source has them', () => {
    const composed = composeTables([table('Units', [['Drink', 1], ['Food', 2]]), table('Sales', [['Food', 20], ['Other', 30]])], 'Caption')
    expect(composed.headers).toEqual(['Caption', 'Units', 'Sales'])
    expect(composed.rows).toEqual([['Drink', 1, undefined], ['Food', 2, 20], ['Other', undefined, 30]])
  })

  it('give a column of the same name its own place where the values contradict', () => {
    const composed = composeTables([table('Units', [['Drink', 1], ['Food', 2]]), table('Units', [['Drink', 9], ['Food', 2]])], 'Caption')
    expect(composed.headers).toEqual(['Caption', 'Units', 'Units (2)'])
    expect(composed.rows).toEqual([['Drink', 1, 9], ['Food', 2, 2]])
  })

  it('keep one column where the sources agree', () => {
    const composed = composeTables([table('Units', [['Drink', 1]]), table('Units', [['Drink', 1], ['Food', 2]])], 'Caption')
    expect(composed.headers).toEqual(['Caption', 'Units'])
    expect(composed.rows).toEqual([['Drink', 1], ['Food', 2]])
  })

  it('know a member under the caption of either source', () => {
    const composed = composeTables(
      [table('Units', [['Food › Dairy', 1, '[Product].[Food].[Dairy]']]), table('Sales', [['Dairy', 2, '[Product].[Food].[Dairy]']])],
      'Caption',
    )
    expect(composed.rows).toEqual([['Food › Dairy', 1, 2]])
    expect(Object.keys(composed.rowProperties!)).toEqual(['Food › Dairy'])
  })

  it('keep two members of one caption apart', () => {
    const composed = composeTables(
      [table('Units', [['Dairy', 1, '[Product].[Drink].[Dairy]']]), table('Sales', [['Dairy', 2, '[Product].[Food].[Dairy]']])],
      'Caption',
    )
    expect(composed.rows).toEqual([['Dairy', 1, undefined], ['Food › Dairy', undefined, 2]])
  })

  it('join members of different hierarchies by their caption, as two cubes name them differently', () => {
    const composed = composeTables(
      [table('Units', [['Food', 1, '[Product].[Food]']]), table('Sales', [['Food', 2, '[Goods].[Food]']])],
      'Caption',
    )
    expect(composed.rows).toEqual([['Food', 1, 2]])
  })

  it('hand on which levels are time, and the members of a crossed row as the list they are', () => {
    const members = [member('[Product].[Food]'), member('[Time].[Q1]')]
    const composed = composeTables(
      [{ headers: ['Caption', 'Units'], items: [{ Caption: 'Food - Q1', Units: 1 }], rowProperties: { 'Food - Q1': members }, timeLevels: ['[Time].[Quarter]'] }],
      'Caption',
    )
    expect(composed.rowProperties!['Food - Q1']).toEqual(members)
    expect(composed.timeLevels).toEqual(['[Time].[Quarter]'])
  })

  it('leave out a source without an answer', () => {
    expect(composeTables([null, table('Units', [['Drink', 1]])], 'Caption').rows).toEqual([['Drink', 1]])
  })

  it('keeps rows without a value to be joined on, each for itself', () => {
    const fruit = { headers: ['name', 'n'], items: [{ name: 'apfel', n: 1 }, { name: 'birne', n: 2 }] }
    const table = composeTables([fruit, { headers: ['Year', 'sales'], items: [{ Year: '1997', sales: 5 }] }], 'Year')
    expect(table.items).toHaveLength(3)
    expect(table.items.map(item => item.name)).toEqual(['apfel', 'birne', undefined])
  })

  it('hand on which slice of an answer they are, each named once', () => {
    const composed = composeTables([{ ...table('Units', [['Food', 1]]), slice: ['Q1'] }, { ...table('Sales', [['Food', 2]]), slice: ['Q1'] }], 'Caption')
    expect(composed.slice).toEqual(['Q1'])
    expect(composeTables([table('Units', [['Food', 1]])], 'Caption')).not.toHaveProperty('slice')
  })
})
