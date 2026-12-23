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
import { aggregatedMembers, filterMembers } from './filterMembers'
import { getMdxRequest } from './MdxRequestConstructor'

const F = { UName: '[Gender].[F]', LNum: '1' }
const M = { UName: '[Gender].[M]', LNum: '1' }

describe('filterMembers', () => {
  it('takes what was picked, with its ancestors and descendants', () => {
    expect(filterMembers({ multipleChoise: true, selectedItems: [F] }, '[Gender]')).toBe(
      'Intersect({Ascendants([Gender].[F]), Descendants([Gender].[F])}, {Ascendants([Gender].[F]), Descendants([Gender].[F])})',
    )
  })

  it('takes a single choice the same way', () => {
    expect(filterMembers({ selectedItem: M }, '[Gender]')).toContain('Ascendants([Gender].[M]), Descendants([Gender].[M])')
  })

  it('starts "all but" from the whole hierarchy, not from the exceptions', () => {
    expect(filterMembers({ multipleChoise: true, selectAll: true, selectedItems: [], deselectedItems: [F] }, '[Gender]')).toBe(
      'Except({AddCalculatedMembers({Descendants({[Gender].Levels(0).Members})})}, {Descendants([Gender].[F])})',
    )
  })

  it('is the whole hierarchy for "all" without exceptions', () => {
    expect(filterMembers({ multipleChoise: true, selectAll: true, selectedItems: [] }, '[Gender]')).toBe(
      'AddCalculatedMembers({Descendants({[Gender].Levels(0).Members})})',
    )
  })

  it('takes out level by level, so a member picked again under one taken out comes back', () => {
    const members = filterMembers(
      {
        multipleChoise: true,
        selectAll: true,
        deselectedItems: [{ UName: '[Time].[1997]', LNum: '0' }],
        selectedItems: [{ UName: '[Time].[1997].[Q2]', LNum: '1' }],
      },
      '[Time]',
    )
    expect(members).toBe(
      'Union({Ascendants([Time].[1997].[Q2]), Descendants([Time].[1997].[Q2])}, {Except({AddCalculatedMembers({Descendants({[Time].Levels(0).Members})})}, {Descendants([Time].[1997])})})',
    )
  })
})

describe('an axis filter in the query', () => {
  const levels = [
    { HIERARCHY_UNIQUE_NAME: '[Gender]', LEVEL_UNIQUE_NAME: '[Gender].[(All)]', LEVEL_NUMBER: '0' },
    { HIERARCHY_UNIQUE_NAME: '[Gender]', LEVEL_UNIQUE_NAME: '[Gender].[Gender]', LEVEL_NUMBER: '1' },
  ]
  const values = { id: 'Values', type: 'Values', originalItem: { HIERARCHY_UNIQUE_NAME: 'Values' } }
  const unitSales = { originalItem: { MEASURE_UNIQUE_NAME: '[Measures].[Unit Sales]' } }
  const gender = (filters: object) => ({
    id: '[Gender]',
    caption: 'Gender',
    type: 'Hierarchy',
    originalItem: { HIERARCHY_UNIQUE_NAME: '[Gender]' },
    filters: { enabled: true, multipleChoise: true, selectedItems: [], ...filters },
  })
  const allButF = gender({ selectAll: true, deselectedItems: [F] })

  it('lets "all but F" through as all but F', async () => {
    const mdx = await getMdxRequest('Sales', [], [], [], [], [allButF], [values], [unitSales], {}, [], [], levels)
    expect(mdx).toMatch(/SET \[FILTER_[^\]]+\] AS 'VisualTotals\(Distinct\(Hierarchize\(Except\(\{AddCalculatedMembers\(\{Descendants\(\{\[Gender\]\.Levels\(0\)\.Members\}\)\}\)\}, \{Descendants\(\[Gender\]\.\[F\]\)\}\)\)\)\)'/)
  })

  it('does the same on rows with a member expanded', async () => {
    const expanded = [{ UName: '[Gender].[All Gender]', LNum: '0', HIERARCHY_UNIQUE_NAME: '[Gender]' }]
    const mdx = await getMdxRequest('Sales', [], [], expanded, [], [allButF], [values], [unitSales], {}, [], [], levels)
    expect(mdx).toContain("Except({AddCalculatedMembers({Descendants({[Gender].Levels(0).Members})})}, {Descendants([Gender].[F])})")
  })

  it('is no filter with nothing chosen', async () => {
    for (const filters of [{}, { multipleChoise: false, selectedItem: { id: null } }]) {
      for (const expanded of [[], [{ UName: '[Gender].[All Gender]', LNum: '0', HIERARCHY_UNIQUE_NAME: '[Gender]' }]]) {
        const mdx = await getMdxRequest('Sales', [], [], expanded, [], [gender(filters)], [values], [unitSales], {}, [], [], levels)
        expect(mdx).not.toContain('FILTER_')
        expect(mdx).not.toContain('undefined')
      }
    }
  })

  it('stays when a member is drilled into, on rows and on columns', async () => {
    const all = [{ UName: '[Gender].[All Gender]', LName: '[Gender].[(All)]', LNum: '0', HIERARCHY_UNIQUE_NAME: '[Gender]' }]
    const rows = await getMdxRequest('Sales', all, [], [], [], [allButF], [values], [unitSales], {}, [], [], levels)
    const columns = await getMdxRequest('Sales', [], all, [], [], [values], [allButF], [unitSales], {}, [], [], levels)
    for (const mdx of [rows, columns]) {
      expect(mdx).toContain('Intersect({Ascendants([Gender].[All Gender]), Descendants([Gender].[All Gender])}, {Except(')
    }
  })

  it('has a set to filter by on rows with a member expanded and everything selected', async () => {
    const expanded = [{ UName: '[Gender].[All Gender]', LNum: '0', HIERARCHY_UNIQUE_NAME: '[Gender]' }]
    const all = gender({ selectAll: true })
    const mdx = await getMdxRequest('Sales', [], [], expanded, [], [all], [values], [unitSales], {}, [], [], levels)
    // Was Hierarchize() with nothing in it: a syntax error from the server.
    expect(mdx).not.toContain('Hierarchize()')
    expect(mdx).toContain('Hierarchize(AddCalculatedMembers({Descendants({[Gender].Levels(0).Members})}))')
  })

  it('keeps a deeper member expanded where the one above it was collapsed', async () => {
    const deep = [
      { UName: '[Gender].[All Gender]', LNum: '0', HIERARCHY_UNIQUE_NAME: '[Gender]' },
      { UName: '[Gender].[All Gender].[F].[Young]', LNum: '2', HIERARCHY_UNIQUE_NAME: '[Gender]' },
    ]
    const rows = await getMdxRequest('Sales', [], [], deep, [], [allButF], [values], [unitSales], {}, [], [], levels)
    const columns = await getMdxRequest('Sales', [], [], [], deep, [values], [allButF], [unitSales], {}, [], [], levels)
    for (const mdx of [rows, columns]) {
      expect(mdx).toContain('{[Gender].[All Gender].[F].[Young]}')
      expect(mdx.split('(').length).toBe(mdx.split(')').length)
    }
  })

  it('does the same on columns', async () => {
    const expanded = [{ UName: '[Gender].[All Gender]', LNum: '0', HIERARCHY_UNIQUE_NAME: '[Gender]' }]
    const mdx = await getMdxRequest('Sales', [], [], [], expanded, [values], [allButF], [unitSales], {}, [], [], levels)
    expect(mdx).toContain("Except({AddCalculatedMembers({Descendants({[Gender].Levels(0).Members})})}, {Descendants([Gender].[F])})")
  })
})

describe('aggregatedMembers', () => {
  it('takes each selected member once, for all under it', () => {
    expect(aggregatedMembers({ multipleChoise: true, selectedItems: [F, M] }, '[Gender]')).toBe('[Gender].[F],[Gender].[M]')
  })

  it('counts a member beside its own parent once', () => {
    const selectedItems = [{ UName: '[C].[USA].[CA]', LNum: '2' }, { UName: '[C].[USA]', LNum: '1' }, { UName: '[C].[USA]', LNum: '1' }]
    const both = '[C].[USA].[CA],[C].[USA]'
    expect(aggregatedMembers({ multipleChoise: true, selectedItems }, '[C]')).toBe(
      `Filter({${both}}, Count(Intersect(Ascendants([C].CurrentMember), {${both}})) = 1)`,
    )
  })

  it('takes the leaves where something is left out, so no parent brings it back', () => {
    expect(aggregatedMembers({ multipleChoise: true, selectAll: true, deselectedItems: [F] }, '[Gender]')).toBe(
      'Except({Descendants({[Gender].Levels(0).Members}, , LEAVES)}, {Descendants([Gender].[F])})',
    )
  })

  it('is nothing where all or none is selected', () => {
    expect(aggregatedMembers({ multipleChoise: true, selectAll: true, deselectedItems: [] }, '[Gender]')).toBeUndefined()
    expect(aggregatedMembers({ multipleChoise: true, selectedItems: [] }, '[Gender]')).toBeUndefined()
  })
})

describe('a filter outside the axes', () => {
  const values = { id: 'Values', type: 'Values', originalItem: { HIERARCHY_UNIQUE_NAME: 'Values' } }
  const sales = { originalItem: { MEASURE_UNIQUE_NAME: '[Measures].[Unit Sales]' } }
  const product = { id: 'p', type: 'Hierarchy', originalItem: { HIERARCHY_UNIQUE_NAME: '[Product]' } }
  const calendar = { HIERARCHY_UNIQUE_NAME: '[Date].[Calendar]', DIMENSION_UNIQUE_NAME: '[Date]' }
  const where = (filters: object) => [{ originalItem: calendar, filters: { enabled: true, multipleChoise: true, originalItem: calendar, ...filters } }]
  const ask = (filters: any[]) => getMdxRequest('Sales', [], [], [], [], [product], [values], [sales], {}, [], filters, [])

  it('is a member of the hierarchy, not of its dimension', async () => {
    const mdx = await ask(where({ selectedItems: [{ UName: '[Date].[Calendar].[2005]', LNum: '1' }] }))
    expect(mdx).toMatch(/MEMBER \[Date\]\.\[Calendar\]\.\[FILTER_[^\]]+\] AS 'Aggregate\(\{\[Date\]\.\[Calendar\]\.\[2005\]\}\)'/)
  })

  it('leaves out what was unticked under "all"', async () => {
    const mdx = await ask(where({ selectAll: true, deselectedItems: [{ UName: '[Date].[Calendar].[2005]', LNum: '1' }] }))
    expect(mdx).toContain('Descendants([Date].[Calendar].[2005])')
    expect(mdx).not.toContain('Aggregate({})')
  })

  it('does not filter at all by an empty choice', async () => {
    expect(await ask(where({ selectedItems: [] }))).not.toContain('FILTER_')
  })
})

describe('a crossing of hierarchies', () => {
  it('is tested for the measures of the query, not the default one', async () => {
    const h = (name: string) => ({ id: name, type: 'Hierarchy', originalItem: { HIERARCHY_UNIQUE_NAME: name } })
    const values = { id: 'Values', type: 'Values', originalItem: { HIERARCHY_UNIQUE_NAME: 'Values' } }
    const mdx = await getMdxRequest('Sales', [], [], [], [], [h('[Product]'), h('[Date]')], [values], [{ originalItem: { MEASURE_UNIQUE_NAME: '[Measures].[Internet Sales]' } }], {}, [], [], [])
    expect(mdx.replace(/\s+/g, ' ')).toMatch(/NonEmpty\( CrossJoin\(.*\), \{\[Measures\]\.\[Internet Sales\]\} \)/)
  })
})

describe('a hierarchy of parents and children', () => {
  const employees = (more: object, filters: object = { enabled: false }) => ({
    id: '[Employees]', type: 'Hierarchy', filters, originalItem: { HIERARCHY_UNIQUE_NAME: '[Employees]', ...more },
  })
  const sheri = { UName: '[Employees].[Sheri]', LName: '[Employees].[Employee Id]', LNum: '1', HIERARCHY_UNIQUE_NAME: '[Employees]' }
  const values = { id: 'Values', type: 'Values', originalItem: { HIERARCHY_UNIQUE_NAME: 'Values' } }
  const unitSales = { originalItem: { MEASURE_UNIQUE_NAME: '[Measures].[Org Salary]' } }
  const own = [
    { HIERARCHY_UNIQUE_NAME: '[Employees]', LEVEL_UNIQUE_NAME: '[Employees].[(All)]', LEVEL_NUMBER: '0' },
    { HIERARCHY_UNIQUE_NAME: '[Employees]', LEVEL_UNIQUE_NAME: '[Employees].[Employee Id]', LEVEL_NUMBER: '1' },
  ]
  const drilled = async (more: object) =>
    (await getMdxRequest('HR', [sheri], [], [], [], [employees(more)], [values], [unitSales], {}, [], [], own)).replace(/\s+/g, ' ')

  it('keeps the totals of the cube, which hold what a manager has beside the reports', async () => {
    for (const more of [{ PARENT_CHILD: 'true' }, { STRUCTURE: '2' }]) {
      const mdx = await drilled(more)
      expect(mdx).not.toContain('VisualTotals')
      // Drilled into, a manager shows the reports.
      expect(mdx).toContain('{Ascendants([Employees].[Sheri]), [Employees].[Sheri].Children}')
    }
    expect(await drilled({ PARENT_CHILD: 'false', STRUCTURE: '0' })).toContain('VisualTotals')
  })

  it('is filtered without adding up what is shown', async () => {
    const filters = { enabled: true, multipleChoise: true, selectedItems: [sheri] }
    const mdx = await getMdxRequest('HR', [], [], [], [], [employees({ PARENT_CHILD: 'true' }, filters)], [values], [unitSales], {}, [], [], own)
    expect(mdx).toContain('Distinct(Hierarchize(')
    expect(mdx).not.toContain('VisualTotals')
  })
})
