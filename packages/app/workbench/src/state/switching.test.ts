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
import { beforeEach, describe, expect, it } from 'vitest'
import { CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { XMLA_TRAFFIC } from 'org.eclipse.daanse.board.app.lib.connection.xmla'
import { createWorkbench } from './workbench'
import { storeConnections } from './connections'

/*
 * Two servers, each with a catalog the other does not have. A request that
 * names the other one's catalog is refused, as Analysis Services and
 * eMondrian refuse it.
 */
const SERVERS: Record<string, { catalog: string; cube: string }> = {
  'https://ssas.test/msmdpump.dll': { catalog: 'AdventureWorks', cube: 'Adventure Works' },
  'https://mondrian.test/xmla': { catalog: 'FoodMart', cube: 'Sales' },
}

function services() {
  const live = new Map<string, any>()
  const sent: { url: string; requestType: string; catalog?: string }[] = []
  const repository = {
    registerConnection(uid: string, _type: string, config: { url: string }) {
      const own = SERVERS[config.url]!
      live.set(uid, {
        async getApi() {
          return {
            async discover(requestType: string, _restrictions: unknown, properties: Record<string, string> = {}) {
              sent.push({ url: config.url, requestType, catalog: properties.Catalog })
              if (properties.Catalog && properties.Catalog !== own.catalog) {
                throw new Error(`the server answered a SOAP fault: no database '${properties.Catalog}'`)
              }
              if (requestType === 'DBSCHEMA_CATALOGS') return [{ CATALOG_NAME: own.catalog }]
              if (requestType === 'MDSCHEMA_CUBES') return [{ CUBE_NAME: own.cube }]
              return []
            },
          }
        },
      })
    },
    removeConnection(uid: string) {
      live.delete(uid)
    },
    getConnection(uid: string) {
      if (!live.has(uid)) throw new Error('not registered')
      return live.get(uid)
    },
  }
  const registry = {
    getRequired(id: unknown) {
      if (id === CONNECTION_REPOSITORY) return repository
      if (id === XMLA_TRAFFIC) return { subscribe: () => () => {} }
      throw new Error(`no service ${String(id)}`)
    },
    get: () => undefined,
  }
  const log = { info() {}, warn() {}, error() {}, debug() {} }
  return { registry, log, sent }
}

beforeEach(() => {
  localStorage.clear()
  storeConnections([
    { uid: 'ssas', name: 'SSAS', url: 'https://ssas.test/msmdpump.dll', catalog: 'AdventureWorks', cube: 'Adventure Works', security: 'None' },
    { uid: 'mondrian', name: 'eMondrian', url: 'https://mondrian.test/xmla', catalog: 'FoodMart', cube: 'Sales', security: 'None' },
  ])
})

describe('switching the server', () => {
  it('asks the new server without the catalog of the one left behind, and lands on its own', async () => {
    const { registry, log, sent } = services()
    const wb = createWorkbench(registry as any, log as any)

    await wb.open('ssas')
    expect(wb.catalog.value).toBe('AdventureWorks')

    await wb.open('mondrian')

    expect(wb.connectionError.value).toBeNull()
    expect(wb.catalog.value).toBe('FoodMart')
    expect(wb.cube.value).toBe('Sales')
    expect(sent.filter(r => r.url === 'https://mondrian.test/xmla').every(r => r.catalog !== 'AdventureWorks')).toBe(true)

    await wb.open('ssas')
    expect(wb.connectionError.value).toBeNull()
    expect(wb.catalog.value).toBe('AdventureWorks')
  })
})

/* The demo server, a preset: two catalogs, and answers that wait to be let go. */
function demo() {
  const built: string[] = []
  const live = new Map<string, any>()
  const held: (() => void)[] = []
  let holding = false
  const repository = {
    registerConnection(uid: string, _type: string, config: { catalogName?: string; url: string }) {
      built.push(String(config.catalogName))
      live.set(uid, {
        async getApi() {
          return {
            async discover(requestType: string, restrictions: Record<string, string>) {
              if (holding) await new Promise<void>(resolve => held.push(resolve))
              if (requestType === 'DBSCHEMA_CATALOGS') return [{ CATALOG_NAME: 'FoodMart' }, { CATALOG_NAME: 'OnTime' }]
              if (requestType === 'MDSCHEMA_CUBES') return [{ CUBE_NAME: restrictions.CATALOG_NAME === 'OnTime' ? 'Flights' : 'Sales' }]
              return []
            },
            async getMDX() {
              return {}
            },
          }
        },
      })
    },
    removeConnection: (uid: string) => void live.delete(uid),
    getConnection(uid: string) {
      if (!live.has(uid)) throw new Error('not registered')
      return live.get(uid)
    },
  }
  const { registry, log } = services()
  const own = { ...registry, getRequired: (id: unknown) => (id === CONNECTION_REPOSITORY ? repository : registry.getRequired(id)) }
  return {
    wb: createWorkbench(own as any, log as any),
    built,
    hold: () => (holding = true),
    release() {
      holding = false
      for (const go of held.splice(0)) go()
    },
  }
}

describe('switching the catalog', () => {
  it('builds the connection anew on the way back too, though a preset is never saved', async () => {
    const { wb, built } = demo()
    await wb.open('preset.emondrian.foodmart')
    await wb.useCatalog('OnTime')
    await wb.useCatalog('FoodMart')
    expect(built.at(-1)).toBe('FoodMart')
    expect(wb.cube.value).toBe('Sales')
  })

  it('leaves the later choice standing where the earlier one is answered after it', async () => {
    const { wb, hold, release } = demo()
    await wb.open('preset.emondrian.foodmart')
    hold()
    const first = wb.useCatalog('OnTime')
    release()
    const second = wb.useCatalog('FoodMart')
    await Promise.all([first, second])
    expect([wb.catalog.value, wb.cube.value]).toEqual(['FoodMart', 'Sales'])
    expect(wb.connecting.value).toBe(false)
  })

  it('runs an entry of the history where it ran', async () => {
    const { wb } = demo()
    await wb.open('preset.emondrian.foodmart')
    await wb.run(wb.activeTab.value, 'SELECT {} ON 0 FROM [Sales]')
    await wb.useCatalog('OnTime')
    await wb.runAgain(wb.history.value[0]!)
    expect(wb.catalog.value).toBe('FoodMart')
    expect(wb.activeTab.value!.result!.catalog).toBe('FoodMart')
    expect(wb.history.value).toHaveLength(1)
  })
})

describe('two tabs of the workbench', () => {
  const theirs = { uid: 'theirs', name: 'Theirs', url: 'https://theirs.test/xmla', catalog: 'A', cube: 'B', security: 'None' }

  /* What another tab does: it writes the storage, and this one hears of it. */
  function elsewhere(key: string, change: (list: any[]) => any[]) {
    const stored = `daanse.workbench.${key}`
    localStorage.setItem(stored, JSON.stringify(change(JSON.parse(localStorage.getItem(stored) ?? '[]'))))
    window.dispatchEvent(new StorageEvent('storage', { key: stored }))
  }
  const uids = () => JSON.parse(localStorage.getItem('daanse.workbench.connections')!).map((c: any) => c.uid)

  it('keep the server the other one added when this one removes its own', async () => {
    const { registry, log } = services()
    const wb = createWorkbench(registry as any, log as any)
    await wb.open('mondrian')
    elsewhere('connections', list => [...list, theirs])
    wb.removeConnection('ssas')
    expect(uids().sort()).toEqual(['mondrian', 'theirs'])
    wb.dispose()
  })

  it('do not bring back a server the other one removed, but keep the one open here', async () => {
    const { registry, log } = services()
    const wb = createWorkbench(registry as any, log as any)
    await wb.open('mondrian')
    elsewhere('connections', () => [])
    expect(wb.active.value?.uid).toBe('mondrian')
    expect(wb.connections.value.some(c => c.uid === 'ssas')).toBe(false)
    wb.dispose()
  })

  it('share the history', async () => {
    const { wb } = demo()
    await wb.open('preset.emondrian.foodmart')
    elsewhere('history', () => [{ mdx: 'SELECT 1', time: 1, outcome: 'ok' }])
    await wb.run(wb.activeTab.value, 'SELECT {} ON 0 FROM [Sales]')
    expect(JSON.parse(localStorage.getItem('daanse.workbench.history')!).map((e: any) => e.mdx)).toEqual(['SELECT {} ON 0 FROM [Sales]', 'SELECT 1'])
    wb.dispose()
  })
})

describe('what is asked of another catalog', () => {
  it('names that catalog as the property too', async () => {
    const { registry, log, sent } = services()
    const wb = createWorkbench(registry as any, log as any)
    await wb.open('mondrian')
    await wb.discover('MDSCHEMA_CUBES', { CATALOG_NAME: 'Other' }).catch(() => undefined)
    expect(sent.at(-1)!.catalog).toBe('Other')
  })
})

describe('removing the server being opened', () => {
  it('ends the opening, and its answer changes nothing', async () => {
    const { registry, log } = services()
    const wb = createWorkbench(registry as any, log as any)
    const opening = wb.open('mondrian')
    wb.removeConnection('mondrian')
    expect(wb.connecting.value).toBe(false)
    await opening
    expect(wb.activeId.value).toBeNull()
    expect(wb.catalog.value).toBe('')
    expect(wb.cubes.value).toEqual([])
    expect(wb.notice.value).toBeNull()
    expect(uidsStored()).toEqual(['ssas'])
  })
  const uidsStored = () => JSON.parse(localStorage.getItem('daanse.workbench.connections')!).map((c: any) => c.uid)
})
