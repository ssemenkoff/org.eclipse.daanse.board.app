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
import { drillthroughStatement } from '../drillthrough'
import { parseMdxRequest } from '../MdxRequestHelper'

const members = ['[Product].[Drink]', '[Measures].[Unit Sales]']
const ask = (statement: string, at = members) => drillthroughStatement({ statement, members: at, cube: 'Sales' })
const START = 'DRILLTHROUGH MAXROWS 100 SELECT {[Measures].[Unit Sales]} ON 0 FROM '

describe('drillthroughStatement', () => {
  it('asks for the cell alone where the query fixes nothing', () => {
    expect(ask('SELECT {[Measures].[Unit Sales]} ON 0, {[Product].[Drink]} ON 1 FROM [Sales] CELL PROPERTIES VALUE')).toBe(
      `${START}[Sales] WHERE ([Product].[Drink])`,
    )
    expect(ask('')).toBe(`${START}[Sales] WHERE ([Product].[Drink])`)
  })

  it('takes the members of the WHERE clause along', () => {
    expect(ask('SELECT {} ON 0 FROM [Sales] WHERE ([Time].[1997].[Q1], [Gender].[F]) CELL PROPERTIES VALUE')).toBe(
      `${START}[Sales] WHERE ([Product].[Drink], [Time].[1997].[Q1], [Gender].[F])`,
    )
  })

  it('takes the measure of the WHERE clause where no axis has one', () => {
    expect(ask('SELECT {} ON 0 FROM [Sales] WHERE [Measures].[Unit Sales]', ['[Product].[Drink]'])).toBe(`${START}[Sales] WHERE ([Product].[Drink])`)
  })

  it('crosses the cell with a set, a named one written out', () => {
    expect(ask('SELECT {} ON 0 FROM [Sales] WHERE {[Time].[1997], [Time].[1998]}')).toBe(
      `${START}[Sales] WHERE CrossJoin({[Time].[1997], [Time].[1998]}, {([Product].[Drink])})`,
    )
    expect(ask("WITH SET [Years] AS '{[Time].[1997]}' SELECT {} ON 0 FROM [Sales] WHERE ([Years], [Gender].[F])")).toBe(
      `${START}[Sales] WHERE CrossJoin({{[Time].[1997]}}, {([Product].[Drink], [Gender].[F])})`,
    )
  })

  it("takes the members the designer's filter adds up, not the calculated member", () => {
    const filter = "WITH MEMBER [Time].[FILTER_x] AS 'Aggregate({[Time].[1997],[Time].[1998]})' SELECT {} ON 0 FROM [Sales] WHERE ([Time].[FILTER_x])"
    expect(ask(filter)).toBe(`${START}[Sales] WHERE CrossJoin({[Time].[1997],[Time].[1998]}, {([Product].[Drink])})`)
  })

  it('keeps the subselects', () => {
    expect(ask('SELECT {} ON 0 FROM (SELECT {[Store].[USA]} ON 0 FROM [Sales]) WHERE ([Gender].[F])')).toBe(
      `${START}(SELECT {[Store].[USA]} ON 0 FROM [Sales]) WHERE ([Product].[Drink], [Gender].[F])`,
    )
  })
})

describe('row and column properties together', () => {
  it('stand beside and above the cells', () => {
    const member = (h: string, name: string) => ({ UName: `[${h}].[${name}]`, Caption: name, HIERARCHY_UNIQUE_NAME: `[${h}]`, __attrs: { Hierarchy: `[${h}]` } })
    const axis = (name: string, ...members: any[]) => ({ __attrs: { name }, Tuples: { Tuple: members.map(Member => ({ Member })) } })
    const answer = {
      Body: { ExecuteResponse: { return: { root: {
        Axes: { Axis: [axis('Axis0', member('Store', 'A')), axis('Axis1', member('Customers', 'X'), member('Customers', 'Y'))] },
        CellData: { Cell: [{ Value: '1', __attrs: { CellOrdinal: '0' } }, { Value: '2', __attrs: { CellOrdinal: '1' } }] },
      } } } },
    }
    const table = parseMdxRequest(answer as any, {
      rows: [{}], columns: [{}], measures: [], showRowsProperties: true, showColumnsProperties: true,
      properties: [
        { HIERARCHY_UNIQUE_NAME: '[Store]', PROPERTY_NAME: 'Type' },
        { HIERARCHY_UNIQUE_NAME: '[Customers]', PROPERTY_NAME: 'Age' },
      ],
    } as any)
    // One row of properties, then the two of the cells, each with its own property first.
    expect(table!.cells.map((row: any[]) => row.length)).toEqual([2, 2, 2])
    expect(table!.cells.slice(1).map((row: any[]) => row[1].Value)).toEqual(['1', '2'])
  })
})
