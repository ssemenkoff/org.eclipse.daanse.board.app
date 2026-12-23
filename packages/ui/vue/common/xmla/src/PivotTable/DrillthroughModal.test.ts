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

import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import DrillthroughModal from './DrillthroughModal.vue'

const rows = [{ Store: 'Store 1' }, { Store: 'Store 2', Sqft: '2000' }]
const answer = { Body: { ExecuteResponse: { return: { root: { row: rows } } } } }

describe('the drillthrough dialog', () => {
  it('has the columns the first row leaves empty', async () => {
    const source = {
      queryDetails: () => [{ statement: 'SELECT {[Measures].[Sqft]} ON 0 FROM [Store]' }],
      getConnection: () => ({ getApi: async () => ({ getDrillthroughMDX: async () => answer }) }),
    }
    const view = mount(DrillthroughModal, {
      props: { cubeName: 'Store' },
      global: {
        provide: { i18n: { language: 'en', t: (key: string) => key }, datasource: ref(source) },
        stubs: { DModal: { template: '<div><slot /></div>' }, DTable: { props: ['columns'], template: '<i>{{ columns.map(c => c.key).join() }}</i>' } },
      },
    })
    await (view.vm as any).open({ i: 0, j: 0 }, { rows: [], columns: [] })
    await flushPromises()
    expect(view.find('i').text()).toBe('Store,Sqft')
  })
})
