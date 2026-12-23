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

/*
 * Several tables put side by side on one column - what the chart's and the
 * table's composer both do with the answers of their sources.
 */

import { memberName } from './Cellset'

interface Member {
  UName?: string
  Caption?: string
  HIERARCHY_UNIQUE_NAME?: string
  __attrs?: { Hierarchy?: string }
}

type Row = Record<string, unknown>

interface Part {
  headers?: string[]
  items?: Row[]
  rowProperties?: Record<string, unknown>
  timeLevels?: unknown[]
  /** Which slice of an answer with more than two axes this table is. */
  slice?: unknown
}

export interface ComposedTable {
  headers: string[]
  items: Row[]
  rows: unknown[][]
  rowProperties?: Record<string, unknown>
  timeLevels?: string[]
  slice?: string[]
}

const membersOf = (held: unknown): Member[] => (Array.isArray(held) ? held : held && typeof held === 'object' ? [held as Member] : [])

/** What a row stands for, whatever it is called: the unique names of its members. None for a source that names no members. */
function identityOf(members: Member[]): string | undefined {
  return members.length && members.every(member => member?.UName) ? members.map(member => member.UName).join('\u0000') : undefined
}

const hierarchiesOf = (members: Member[]): string =>
  members.map(member => member.__attrs?.Hierarchy ?? member.HIERARCHY_UNIQUE_NAME ?? String(member.UName).split('].')[0]).join('\u0000')

const isGiven = (value: unknown) => value !== undefined && value !== null && value !== ''

/**
 * One row per value of the column the tables are joined on.
 *
 * A member is one row under whatever caption each answer gave it: Dairy is
 * spelt Food › Dairy where Drink has one too, and just Dairy where it has
 * not. Two members of one hierarchy that share a caption stay two rows.
 * Anything else is joined by what the column says.
 *
 * A column two tables both have is one column as long as they do not
 * contradict each other. Where they do - Unit Sales of a year and of its
 * first quarter - the later one gets a column of its own, `Unit Sales (2)`:
 * it used to replace the earlier one without a word.
 */
export function composeTables(tables: (Part | null | undefined)[], composeBy: string): ComposedTable {
  const parts = tables.filter((part): part is Part => !!part && Array.isArray(part.items))
  const rows: { key: unknown; members: Member[]; item: Row }[] = []
  const byIdentity = new Map<string, (typeof rows)[number]>()
  const byKey = new Map<unknown, (typeof rows)[number]>()
  const headers: string[] = []
  const rowProperties: Record<string, unknown> = {}
  const timeLevels = new Set<string>()
  const slice = new Set<string>()

  for (const part of parts) {
    const targets = part.items!.map(row => {
      const key = row[composeBy]
      const held = part.rowProperties?.[String(key ?? '')]
      const members = membersOf(held)
      const identity = identityOf(members)
      // Without a value to be joined on, a row is one of its own: six of them were one.
      const named = isGiven(key) ? byKey.get(key) : undefined
      const another = named && identity && identityOf(named.members) && hierarchiesOf(named.members) === hierarchiesOf(members)
      let target = (identity && byIdentity.get(identity)) || (another ? undefined : named)
      if (!target) {
        const own = named && identity ? members.map(member => memberName(member.UName!, String((member as { Caption?: unknown }).Caption ?? ''))).join(' - ') : key
        target = { key: own, members, item: {} }
        rows.push(target)
        if (isGiven(own)) byKey.set(own, target)
      }
      if (identity && !byIdentity.has(identity)) byIdentity.set(identity, target)
      const caption = String(target.key ?? '')
      const before = rowProperties[caption]
      if (held !== undefined && !Array.isArray(before) && !Array.isArray(held)) rowProperties[caption] = { ...(before as object), ...(held as object) }
      else if (before === undefined && held !== undefined) rowProperties[caption] = held
      return target
    })

    const columns = part.headers ?? [...new Set(part.items!.flatMap(row => Object.keys(row)))]
    const contradicts = (from: string, to: string) =>
      part.items!.some((row, at) => {
        const there = targets[at].item[to]
        return isGiven(there) && isGiven(row[from]) && String(there) !== String(row[from])
      })
    // Decided for every column before any value is written: two rows of one part may share a target.
    const names = new Map<string, string>()
    for (const column of columns) {
      let name = column
      if (column !== composeBy) {
        for (let n = 2; headers.includes(name) && contradicts(column, name); n++) name = `${column} (${n})`
      }
      names.set(column, name)
    }
    for (const name of names.values()) if (!headers.includes(name)) headers.push(name)
    part.items!.forEach((row, at) => {
      const { item, key } = targets[at]
      for (const [column, value] of Object.entries(row)) {
        if (column === composeBy) item[column] = key
        else if (value !== undefined || !(column in item)) item[names.get(column) ?? column] = value
      }
    })
    for (const level of part.timeLevels ?? []) timeLevels.add(String(level))
    for (const member of Array.isArray(part.slice) ? part.slice : []) slice.add(String(member))
  }

  const items = rows.map(row => row.item)
  return {
    headers,
    items,
    rows: items.map(item => headers.map(header => item[header])),
    ...(Object.keys(rowProperties).length ? { rowProperties } : {}),
    ...(timeLevels.size ? { timeLevels: [...timeLevels] } : {}),
    // Joined or not, it is still a part of what was asked: whoever draws it has to be able to say so.
    ...(slice.size ? { slice: [...slice] } : {}),
  }
}
