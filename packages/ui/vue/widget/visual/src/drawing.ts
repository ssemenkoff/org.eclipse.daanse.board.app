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
 * A table and the settings, made into what ECharts draws.
 *
 * Nothing here touches a canvas, so all of it is tested without one: the
 * widget only hands the result to the chart. What a kind cannot draw from
 * the table it was given comes back as a problem with a name, which the
 * widget says in words, rather than as an empty canvas that says nothing.
 */

import type { Table } from './table'
import { Context, type Drawing, type Look, type Option } from './context'
import { bars3d } from './kinds/bars3d'
import { surface } from './kinds/surface'
import { scatter3d } from './kinds/scatter3d'
import { sunburst } from './kinds/sunburst'
import { treemap } from './kinds/treemap'
import { sankey } from './kinds/sankey'
import { race } from './kinds/race'
import { calendar } from './kinds/calendar'
import { stream } from './kinds/stream'
import { waterfall } from './kinds/waterfall'
import { chord } from './kinds/chord'
import { boxplot } from './kinds/boxplot'
import { cube } from './kinds/cube'
import { candlestick } from './kinds/candlestick'
import { sankey3d } from './kinds/sankey3d'
import { area, bar, line, pie } from './kinds/plain'

export { HOME_VIEW, homeOf, SMALL, WORDS, type Drawing, type Look, type Opened, type Option, type Problem, type Word } from './context'
export { dayOf } from './kinds/calendar'
export { summaryOf } from './kinds/boxplot'

export const KINDS = [
  'bars3d',
  'surface',
  'scatter3d',
  'sunburst',
  'treemap',
  'sankey',
  'race',
  'calendar',
  'stream',
  'waterfall',
  'chord',
  'boxplot',
  'cube',
  'candlestick',
  'sankey3d',
  'bar',
  'line',
  'area',
  'pie',
] as const
export type Kind = (typeof KINDS)[number]

/** The plain charts the board's Chart.js chart draws too: offered where any kind is, in no family of their own. */
export const PLAIN: ReadonlySet<Kind> = new Set(['bar', 'line', 'area', 'pie'])

/** The kinds drawn in a 3D box, which turn and take the lighting. */
export const SPATIAL: ReadonlySet<Kind> = new Set(['bars3d', 'surface', 'scatter3d', 'cube', 'sankey3d'])

/** How each kind is drawn: one module each, under kinds/. */
const DRAWERS: Record<Kind, (context: Context) => Drawing> = {
  bars3d,
  surface,
  scatter3d,
  sunburst,
  treemap,
  sankey,
  race,
  calendar,
  stream,
  waterfall,
  chord,
  boxplot,
  cube,
  candlestick,
  sankey3d,
  bar,
  line,
  area,
  pie,
}

/** A kind by what is stored: the enum's name (BARS3D) or its literal (bars3d). */
export function kindOf(stored: unknown): Kind {
  const text = String(stored ?? '').toLowerCase().replace(/_/g, '')
  return (KINDS as readonly string[]).includes(text) ? (text as Kind) : 'bars3d'
}

export function draw(table: Table | null, look: Look): Drawing {
  if (!table) return { problem: 'noData' }
  if (!table.rows.length) return { problem: table.headers.length ? 'noRows' : 'noData' }
  return DRAWERS[look.kind](new Context(table, look))
}

/** What a chart shows rather than how it is made: other values of the same shape. */
const CONTENT = new Set(['data', 'links', 'nodes', 'categories'])

/**
 * The shape of a drawing: which parts it has, how many of each, and what
 * each part says. A new drawing of the same shape is merged into the chart,
 * so its marks move to their new places; one of another shape - fewer
 * series, a calendar less, an axis whose bounds a film had fixed - is drawn
 * afresh, since a merge keeps whatever the new drawing does not mention.
 */
export function shapeOf(option: Option): string {
  return Object.keys(option)
    .filter((key) => option[key] !== undefined)
    .sort()
    .map((key) => {
      const value: unknown = option[key]
      if (CONTENT.has(key) || value === null || typeof value !== 'object') return key
      if (!Array.isArray(value)) return `${key}{${shapeOf(value as Option)}}`
      return `${key}:${value.length}[${value.map((each) => (each && typeof each === 'object' && !Array.isArray(each) ? shapeOf(each) : '')).join(';')}]`
    })
    .join(',')
}

/**
 * A drawing that goes on from what is on screen: a race from the step it is
 * at, a 3D box from where it was turned to. The new drawing says where both
 * start, and would send them back there with every answer of a polled source.
 * The camera is left alone only while its start is the same: a tile that
 * changed its size stands the box off by another distance.
 */
export function goingOn(option: Option, shown: Option | undefined, sameHome: boolean): Option {
  const first = (part: unknown): Option | undefined => (Array.isArray(part) ? part[0] : part) as Option | undefined
  const step = first(shown?.timeline)?.currentIndex
  if (option.baseOption?.timeline && typeof step === 'number' && step < (option.options?.length ?? 0)) {
    return { ...option, baseOption: { ...option.baseOption, timeline: { ...option.baseOption.timeline, currentIndex: step } } }
  }
  const camera = first(shown?.grid3D)?.viewControl
  if (sameHome && option.grid3D?.viewControl && camera) {
    const { alpha, beta, distance } = camera
    return { ...option, grid3D: { ...option.grid3D, viewControl: { ...option.grid3D.viewControl, alpha, beta, distance } } }
  }
  return option
}
