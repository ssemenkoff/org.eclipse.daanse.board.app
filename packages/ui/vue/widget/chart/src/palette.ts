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
 * What the chart's palette gives a dataset.
 *
 * Bars, lines and radar draw one colour per series, so the series' place
 * picks the colour. Pie, doughnut and polar area draw one colour per slice,
 * so each slice takes the next colour and the series' place does not count.
 * The list repeats when there are more series or slices than colours.
 */

import { parsePalette } from 'org.eclipse.daanse.board.app.ui.vue.controls'

const PER_SLICE = new Set(['pie', 'doughnut', 'polarArea'])

export function paletteColour(palette: unknown, chartType: string, seriesIndex: number, points: number): string | string[] | undefined {
  const colours = parsePalette(palette)
  if (!colours.length) return undefined
  if (PER_SLICE.has(chartType)) {
    return Array.from({ length: Math.max(points, 1) }, (_, i) => colours[i % colours.length]!)
  }
  return colours[seriesIndex % colours.length]
}

/** The types drawn round a centre, which have no x and y axis. */
export const isRound = (chartType: string): boolean => PER_SLICE.has(chartType) || chartType === 'radar'

/*
 * What a chart of slices is drawn with where nobody chose a colour. The
 * source proposes one colour per series, and a pie has one series: every
 * slice, and every entry of the legend, came out the same.
 */
const SLICES = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac']

export function sliceColours(chartType: string, proposed: unknown, points: number): string[] | undefined {
  if (!PER_SLICE.has(chartType) || Array.isArray(proposed)) return undefined
  return Array.from({ length: Math.max(points, 1) }, (_, i) => SLICES[i % SLICES.length]!)
}
