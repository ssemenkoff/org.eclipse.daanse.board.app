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

/**
 * The statement that asks for the records behind one cell. A cell stands
 * for more than the headers beside it: the page and chapter it is on, the
 * WHERE clause and the subselects of its query. Left out, the server hands
 * back records of cells nobody looked at.
 */

import { afterFrom, keywordAt, namedSetsOf, skipQuoted, whereClauseOf, withoutComments, withSets } from './details'

export interface DrillthroughOptions {
  /** The statement the cell came from. */
  statement: string
  /** The members the cell stands at, by unique name: its row, its column, its page and chapter. */
  members: string[]
  /** The cube, where the statement names none. */
  cube: string
  maxRows?: number
}

/** The parts of a list, cut at the commas outside any parentheses, braces, brackets and quotes. */
function listed(text: string): string[] {
  const found: string[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i < text.length; i++) {
    const quoted = skipQuoted(text, i)
    if (quoted > i) i = quoted
    else if ('({'.includes(text[i]!)) depth++
    else if (')}'.includes(text[i]!)) depth--
    else if (text[i] === ',' && depth === 0) {
      found.push(text.slice(from, i))
      from = i + 1
    }
  }
  found.push(text.slice(from))
  return found.map(part => part.trim()).filter(Boolean)
}

/** What stands in the parentheses around the whole text, or the text itself. */
function unwrapped(text: string): string {
  const inside = text.trim()
  if (!inside.startsWith('(') || !inside.endsWith(')')) return inside
  let depth = 0
  for (let i = 0; i < inside.length; i++) {
    const quoted = skipQuoted(inside, i)
    if (quoted > i) i = quoted
    else if (inside[i] === '(') depth++
    else if (inside[i] === ')' && --depth === 0 && i < inside.length - 1) return inside
  }
  return inside.slice(1, -1).trim()
}

/** The text up to the first of the clauses that may follow it. */
function before(text: string, ...clauses: string[]): string {
  const ends = clauses.flatMap(clause => keywordAt(text, clause).slice(0, 1))
  return text.slice(0, ends.length ? Math.min(...ends) : undefined).trim()
}

/*
 * Calculated members that only add others up, by name: a drillthrough takes
 * no calculated member, but the ones it adds up are a set it does take. The
 * designer writes its filters this way.
 */
function aggregatesOf(statement: string): Map<string, string> {
  const text = withoutComments(statement)
  const found = new Map<string, string>()
  for (const at of keywordAt(text, 'MEMBER')) {
    const definition = /^MEMBER\s+((?:\[(?:[^\]]|\]\])*\]\.?)+)\s+AS\s+'?\s*Aggregate\s*\(/i.exec(text.slice(at))
    if (!definition) continue
    const open = at + definition[0].length - 1
    let depth = 0
    for (let i = open; i < text.length; i++) {
      // Inside the quotes of an older spelling brackets still are names.
      const quoted = text[i] === '[' ? skipQuoted(text, i) : i
      if (quoted > i) i = quoted
      else if ('({'.includes(text[i]!)) depth++
      else if (')}'.includes(text[i]!) && --depth === 0) {
        const parts = listed(text.slice(open + 1, i))
        // A second argument is what is added up, not over what.
        if (parts.length === 1) found.set(definition[1]!.toLowerCase(), parts[0]!)
        break
      }
    }
  }
  return found
}

const isMeasure = (name: string) => /^\[Measures\]\s*\./i.test(name)
const isMember = (text: string) => /^(?:&?\[(?:[^\]]|\]\])*\]\s*\.?\s*)+$/.test(text)

export function drillthroughStatement({ statement, members, cube, maxRows = 100 }: DrillthroughOptions): string {
  const named = namedSetsOf(statement)
  const aggregates = aggregatesOf(statement)
  const sets: string[] = []
  const tuple = members.filter(name => !isMeasure(name))
  // Without a measure on the axes the one of the WHERE clause answers, or the cube's default.
  let measure = members.find(isMeasure)

  for (const part of listed(unwrapped(before(whereClauseOf(statement), 'CELL')))) {
    const written = aggregates.get(part.toLowerCase()) ?? withSets(part, named)
    if (isMeasure(written) && isMember(written)) measure ??= written
    else if (isMember(written)) tuple.push(written)
    else sets.push(written.startsWith('{') ? written : `{${written}}`)
  }

  const from = before(afterFrom(withoutComments(statement)) ?? '', 'WHERE', 'CELL') || (cube.startsWith('[') ? cube : `[${cube}]`)
  const cell = tuple.length ? `(${tuple.join(', ')})` : ''
  const where = sets.reduceRight((rest, set) => (rest ? `CrossJoin(${set}, ${rest})` : set), sets.length && cell ? `{${cell}}` : cell)
  return `DRILLTHROUGH MAXROWS ${maxRows} SELECT ${measure ? `{${measure}} ON 0 ` : ''}FROM ${from}${where ? ` WHERE ${where}` : ''}`
}
