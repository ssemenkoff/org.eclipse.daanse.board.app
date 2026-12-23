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

import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'

/* What the editor is given; the package itself brings a language server along. */
vi.mock('org.eclipse.daanse.board.app.lib.lsp.lang.mdx', () => ({ mdxMetadata: (source: unknown) => source }))
vi.mock('org.eclipse.daanse.board.app.ui.vue.common.xmla', () => ({ signatureOf: () => '' }))

import { useMetadataEditing } from './editing'
import { hierarchiesIn, shareHierarchy } from './metadata'

const metadata: any = {
  dimensions: [],
  hierarchies: [{ HIERARCHY_UNIQUE_NAME: '[Date].[Calendar]' }, { HIERARCHY_UNIQUE_NAME: '[Date].[Fiscal]' }, { HIERARCHY_UNIQUE_NAME: '[Gender]' }],
  levels: [{ LEVEL_UNIQUE_NAME: '[Measures].[MeasuresLevel]' }, { LEVEL_UNIQUE_NAME: '[Gender].[Gender]' }],
  measures: [], sets: [], kpis: [], members: [], functions: [],
}

describe('the hierarchies a piece of MDX names', () => {
  it('are told apart within one dimension', () => {
    expect([...hierarchiesIn(metadata, '{[Date].[Calendar].[Year].&[2005], [Gender].[F]}')]).toEqual(['[Date].[Calendar]', '[Gender]'])
    expect(shareHierarchy(metadata, '{[Date].[Calendar].[2005]}', '[Date].[Fiscal].[2005]')).toBe(false)
    expect(shareHierarchy(metadata, '[Gender].[F]', '[Gender].[M]')).toBe(true)
  })

  it('are nobody’s to say where the cube does not know the name', () => {
    expect(shareHierarchy(metadata, '[TopTen]', '[Gender].[M]')).toBeUndefined()
  })
})

describe('what the editor completes from', () => {
  const membersOf = vi.fn(async () => [{ MEMBER_UNIQUE_NAME: '[Date].[Calendar].[2005].[Q1]' }])
  const [source] = useMetadataEditing({ metadata: ref(metadata), cubes: ref([]), generation: ref(1), membersOf } as any) as any

  it('leaves the level of the measures out', () => {
    expect(source.items().map((i: any) => i.uniqueName)).not.toContain('[Measures].[MeasuresLevel]')
    expect(source.items().map((i: any) => i.uniqueName)).toContain('[Gender].[Gender]')
  })

  it('asks for the children of a member that was never loaded', async () => {
    expect((await source.children('[Date].[Calendar].[2005]')).map((i: any) => i.uniqueName)).toEqual(['[Date].[Calendar].[2005].[Q1]'])
    expect(membersOf).toHaveBeenCalledWith({ MEMBER_UNIQUE_NAME: '[Date].[Calendar].[2005]', TREE_OP: 1 })
  })
})
