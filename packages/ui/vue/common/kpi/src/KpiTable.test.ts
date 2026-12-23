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

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import KpiTable from './KpiTable.vue'
import { numberOf, standingOf } from './kpiValue'

const i18n = { t: (key: string) => key }

describe('a KPI', () => {
  it('has its numbers read from the text the server sends', () => {
    expect(numberOf('1.2609503E7')).toBe(12609503)
    expect(numberOf('')).toBeNull()
    expect(numberOf('n/a')).toBeNull()
  })

  it('stands good, bad or neither, from -1 to 1', () => {
    expect(['1', '0', '-1', null].map(standingOf)).toEqual(['good', 'even', 'bad', null])
  })

  it('is shown as a number, a trend of nothing as neither rising nor falling', () => {
    const view = mount(KpiTable, {
      props: { tableData: [{ type: 'KPI', name: 'Sales', value: '1.2609503E7', goal: null, status: '1', trend: '0' }], headerBackground: '#123456' },
      global: { provide: { i18n, trendVisualType: 'Arrow', statusVisualType: 'Lights' } },
    })
    const cells = view.findAll('tbody td').map(cell => cell.text())
    expect(cells[1]).not.toContain('E7')
    expect(cells[1].replace(/\D/g, '')).toBe('12609503')
    expect(cells.slice(2)).toEqual(['-', '🟢', '➡️'])
    expect(view.find('thead').attributes('style')).toContain('#123456')
  })
})
