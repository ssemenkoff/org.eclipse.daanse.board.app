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
import { KpiComposer } from '../src/classes'

const folder = (name: string, ...children: unknown[]) => ({ type: 'Folder', name, children })
// As a source answers it: in its folder already, and still naming the way there.
const kpi = (name: string, displayFolder = '') => ({ type: 'KPI', name, displayFolder, children: [] })

describe('the folders of several KPI sources', () => {
  it('are one folder per name on every level', async () => {
    const answers: Record<string, unknown[]> = {
      a: [folder('Financial', folder('Grow Revenue', kpi('Channel Revenue', 'Financial\\Grow Revenue')))],
      b: [folder('Financial', folder('Grow Revenue', kpi('Revenue', 'Financial\\Grow Revenue')), folder('Margin', kpi('Net Income')))],
    }
    const composer = new KpiComposer({} as never)
    Object.assign(composer, {
      connectedDatasources: ['a', 'b'],
      datasourceRepository: { getDatasource: (id: string) => ({ getData: async () => answers[id] }) },
    })
    expect(await composer.getData('KPI')).toEqual([
      folder('Financial', folder('Grow Revenue', kpi('Channel Revenue', 'Financial\\Grow Revenue'), kpi('Revenue', 'Financial\\Grow Revenue')), folder('Margin', kpi('Net Income'))),
    ])
  })
})
