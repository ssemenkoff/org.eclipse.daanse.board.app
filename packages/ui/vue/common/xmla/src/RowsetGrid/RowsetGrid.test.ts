// @vitest-environment jsdom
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
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import RowsetGrid from './RowsetGrid.vue'

vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (importOriginal) => ({
  ...((await importOriginal()) as object),
  useTranslation: () => ({ t: (key: string) => key }),
}))

describe('RowsetGrid', () => {
  it('sorts a written number by the number', async () => {
    const rows = [{ Value: 37792, Formatted: '37,792' }, { Value: 841, Formatted: '841' }, { Value: 5976, Formatted: '5,976' }]
    const grid = mount(RowsetGrid, { props: { rows, sortAs: { Formatted: 'Value' } } })
    await grid.findAll('.rowset__sort')[1].trigger('click')
    expect(grid.findAll('tbody tr').map(row => row.findAll('td')[1].text())).toEqual(['841', '5,976', '37,792'])
  })
})
