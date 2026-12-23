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
 * The table's own rules (#1265): which rows are shown, and which colour a
 * cell gets. The rules are modelled (DataTableColorRule, DataTableFilterRule);
 * a stored board hands them over as plain objects and the settings dialog
 * as modelled ones, so they are read here by their feature names.
 */

import { textOn } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import {
  DataTableCondition,
  getDataTableCondition,
  getDataTableConditionByLiteral,
} from './gen/DataTableCondition'
import { DataTableColorTarget, getDataTableColorTarget, getDataTableColorTargetByLiteral } from './gen/DataTableColorTarget'
import { DataTableFilterMatch, getDataTableFilterMatch, getDataTableFilterMatchByLiteral } from './gen/DataTableFilterMatch'

export type Row = Record<string, unknown>

/** A rule as far as matching reads it. */
export interface RuleLike {
  column?: string
  condition?: string
  value?: string
  valueTo?: string
}

export interface ColorRuleLike extends RuleLike {
  color?: string
  textColor?: string
  target?: string
}

/** The colour of a cell: its background and, where it can be said, its text. */
export interface CellColor {
  background: string
  text?: string
}

/** A list as a stored board holds it (an array) or a live one (an EList). */
export const listOf = <T>(held: unknown): T[] =>
  held && typeof held !== 'string' && typeof (held as any)[Symbol.iterator] === 'function'
    ? Array.from(held as Iterable<T>)
    : []

/* The model holds the name (EQUALS); a hand-written board may hold the literal (equals). */
export const conditionOf = (held: unknown): DataTableCondition =>
  getDataTableConditionByLiteral(String(held ?? '')) ??
  getDataTableCondition(String(held ?? '')) ??
  DataTableCondition.EQUALS

export const targetOf = (held: unknown): DataTableColorTarget =>
  getDataTableColorTargetByLiteral(String(held ?? '')) ??
  getDataTableColorTarget(String(held ?? '')) ??
  DataTableColorTarget.CELL

export const matchOf = (held: unknown): DataTableFilterMatch =>
  getDataTableFilterMatchByLiteral(String(held ?? '')) ??
  getDataTableFilterMatch(String(held ?? '')) ??
  DataTableFilterMatch.ALL

const isEmpty = (value: unknown) => value === undefined || value === null || String(value).trim() === ''

const asNumber = (value: unknown): number | undefined => {
  if (isEmpty(value) || typeof value === 'boolean') return undefined
  const number = Number(value)
  if (Number.isFinite(number)) return number
  /*
   * A decimal comma, where it can be nothing else: 99,6 and 1.234,56. What
   * stands before three digits may as well be a thousands separator - 1,234 -
   * and is left as the text it is.
   */
  const text = String(value).trim()
  const comma = /^[-+]?(\d+|\d{1,3}(\.\d{3})+),(\d+)$/.exec(text)
  if (!comma || (comma[3].length === 3 && !comma[2])) return undefined
  return Number(text.replace(/\./g, '').replace(',', '.'))
}

/* A day written as 31.12.2011 or 2011-12-31, with or without a time. */
const asDate = (value: unknown): number | undefined => {
  if (value instanceof Date) return value.getTime()
  const match = /^(?:(\d{1,2})\.(\d{1,2})\.(\d{4})|(\d{4})-(\d{2})-(\d{2}))(?:[T ,]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(
    String(value ?? '').trim(),
  )
  if (!match) return undefined
  const [year, month, day] = match[3] ? [match[3], match[2], match[1]] : [match[4], match[5], match[6]]
  if (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31) return undefined
  return Date.UTC(Number(year), Number(month) - 1, Number(day), Number(match[7] ?? 0), Number(match[8] ?? 0), Number(match[9] ?? 0))
}

/* Numbers by size and days by time where both are, everything else as text. */
export const compare = (left: unknown, right: unknown): number => {
  for (const read of [asNumber, asDate]) {
    const [a, b] = [read(left), read(right)]
    if (a !== undefined && b !== undefined) return a - b
  }
  return String(left ?? '').localeCompare(String(right ?? ''), undefined, { numeric: true })
}

/**
 * Whether a row meets a rule. `resolve` puts the current values of
 * variables into the rule's values ({name}).
 */
export function matches(rule: RuleLike, row: Row, resolve: (text: string) => string = (t) => t): boolean {
  const column = String(rule.column ?? '')
  if (!column) return false
  const cell = row[column]
  const value = resolve(String(rule.value ?? ''))
  switch (conditionOf(rule.condition)) {
    case DataTableCondition.EMPTY:
      return isEmpty(cell)
    case DataTableCondition.NOT_EQUALS:
      return isEmpty(cell) || compare(cell, value) !== 0
    case DataTableCondition.CONTAINS:
      return !isEmpty(cell) && String(cell).toLocaleLowerCase().includes(value.toLocaleLowerCase())
    case DataTableCondition.GREATER_THAN:
      return !isEmpty(cell) && compare(cell, value) > 0
    case DataTableCondition.LESS_THAN:
      return !isEmpty(cell) && compare(cell, value) < 0
    case DataTableCondition.BETWEEN: {
      const to = resolve(String(rule.valueTo ?? ''))
      return !isEmpty(cell) && compare(cell, value) >= 0 && compare(cell, to) <= 0
    }
    default:
      return !isEmpty(cell) && compare(cell, value) === 0
  }
}

/**
 * The rows the filter rules let through, in their order. A rule without a
 * column says nothing and is left out; without any rule every row passes.
 */
export function filterRows(rows: Row[], rules: unknown, match: unknown, resolve?: (text: string) => string): Row[] {
  const active = listOf<RuleLike>(rules).filter((rule) => !!String(rule?.column ?? ''))
  if (!active.length) return rows
  const any = matchOf(match) === DataTableFilterMatch.ANY
  return rows.filter((row) =>
    any ? active.some((rule) => matches(rule, row, resolve)) : active.every((rule) => matches(rule, row, resolve)),
  )
}

/**
 * The colour of one cell: the first colour rule that paints it - a cell
 * rule on its column, or a row rule - and otherwise the colour the source
 * sent with its value. The table's rules win over the source.
 */
export function cellColor(
  row: Row,
  column: string,
  rules: unknown,
  sourceColors: Record<string, Record<string, string>> | undefined,
  resolve?: (text: string) => string,
): CellColor | undefined {
  for (const rule of listOf<ColorRuleLike>(rules)) {
    const background = String(rule?.color ?? '').trim()
    if (!background) continue
    if (targetOf(rule.target) === DataTableColorTarget.CELL && rule.column !== column) continue
    if (!matches(rule, row, resolve)) continue
    const text = String(rule.textColor ?? '').trim() || textOn(background)
    return text ? { background, text } : { background }
  }
  const value = row[column]
  if (value === undefined || value === null) return undefined
  const background = sourceColors?.[column]?.[String(value)]
  if (!background) return undefined
  const text = textOn(background)
  return text ? { background, text } : { background }
}

/** Every value of the rules, for the variables they name. */
export function ruleTexts(...ruleLists: unknown[]): string[] {
  return ruleLists.flatMap((rules) =>
    listOf<RuleLike>(rules).flatMap((rule) => [String(rule?.value ?? ''), String(rule?.valueTo ?? '')]),
  )
}
