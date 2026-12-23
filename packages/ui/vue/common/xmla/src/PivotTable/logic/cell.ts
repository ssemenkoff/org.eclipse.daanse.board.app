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

import { CELL_ERROR, cellColorOf, cellErrorOf } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import type { FormatEvaluator } from './conditionalFormat'
import type { PivotCell, PivotData } from './types'

/** A colour property as CSS; the servers count it as MDX does, red lowest. */
export const cellColor = cellColorOf

// FONT_FLAGS is a bit mask: 1 bold, 2 italic, 4 underline, 8 strikeout
export const fontFlagStyles = (flags: number) => {
  const styles: Record<string, string | number> = {}
  if (!flags) return styles
  if (flags & 1) styles['font-weight'] = 800
  if (flags & 2) styles['font-style'] = 'italic'
  const decoration = [flags & 4 && 'underline', flags & 8 && 'line-through'].filter(Boolean).join(' ')
  if (decoration) styles['text-decoration'] = decoration
  return styles
}

export interface CellDefaults {
  textColor: string
  backgroundColor: string
  fontSize: number
  textAlign: 'left' | 'center' | 'right'
}

// Inline style of a cell; geometry is added by the caller
export const cellStyle = (cell: PivotCell, defaults: CellDefaults, format: FormatEvaluator) => {
  let color = cellColor(cell.FORE_COLOR ?? cell.ForeColor) ?? defaults.textColor
  let background = cellColor(cell.BACK_COLOR ?? cell.BackColor) ?? defaults.backgroundColor
  let fontWeight: number | undefined

  const conditional = format(cell.Value ?? cell.FmtValue)
  if (conditional) {
    if (conditional.backgroundColor) background = conditional.backgroundColor
    if (conditional.textColor) color = conditional.textColor
    if (conditional.fontWeight) fontWeight = conditional.fontWeight
  }

  const fontSize = cell.FONT_SIZE ?? cell.FontSize
  const style: Record<string, string | number> = {
    'text-align': isNumericValue(cell.Value) ? 'right' : defaults.textAlign,
    color,
    'background-color': background,
    ...fontFlagStyles(parseInt(String(cell.FONT_FLAGS ?? cell.FontFlags))),
    'font-size': fontSize ? `${parseInt(String(fontSize))}px` : `${defaults.fontSize}px`,
  }
  if (fontWeight !== undefined) style['font-weight'] = fontWeight
  return style
}

const isNumericValue = (value: unknown) =>
  value !== undefined && value !== null && value !== '' && !Number.isNaN(Number(value))

/*
 * Whether the server only wrote the number out rather than formatted it: the
 * same digits as the value, under no format of the cube's. `641.70` for 641.7
 * or `1997` under the format "0" is how the cube wants it read.
 */
const isUnformatted = (cell: PivotCell) => {
  const text = String(cell.FmtValue).trim()
  if (text === '' || Number.isNaN(Number(text))) return false
  // A text that looks like a number: the year 2012, an article number.
  if (cell.__attrs?.ValueType === 'string') return false
  // The answer says nothing of a format: the text may be one's work - 1997 under "0" - and is left alone.
  if (cell.Value !== undefined && cell.FormatString === undefined) return false
  const format = typeof cell.FormatString === 'string' ? cell.FormatString.trim() : ''
  if (format && !/^(standard|general( number)?)$/i.test(format)) return false
  return cell.Value === undefined || String(Number(text)) === text
}

// Formatted text of a cell: FmtValue when the server sent one, numbers as the
// caller formats them. No default: only the caller knows the language on
// screen (useFormat().number), and a fixed one is wrong for everybody else.
export const cellText = (cell: PivotCell, formatNumber: (value: number) => string): string => {
  if (cellError(cell)) return CELL_ERROR
  if (typeof cell.FmtValue === 'string' && !isUnformatted(cell)) return cell.FmtValue
  let value = typeof cell.FmtValue === 'string' ? cell.FmtValue : cell.Value
  if (value === undefined || value === null || typeof value === 'object') return ''
  if (typeof value === 'string') {
    if (value.trim() === '' || Number.isNaN(Number(value))) return value
    value = Number(value)
  }
  return typeof value === 'number' ? formatNumber(value) : String(value)
}

/** The server's reason, for a cell it could not calculate. */
export const cellError = (cell: PivotCell): string | null => cellErrorOf(cell.Value) ?? cellErrorOf(cell.FmtValue)

// Write-back: UPDATEABLE is CELL_UPDATE_ENABLED (1) or CELL_UPDATE_ENABLED_WITH_UPDATE (2)
export const isCellEditable = (cell: PivotCell | undefined) => {
  if (!cell) return false
  const value = cell.UPDATEABLE?.Value ?? cell.UPDATEABLE ?? cell.Updateable?.Value ?? cell.Updateable
  return Number(value) === 1 || Number(value) === 2
}

// UNames that identify the cell at (i, j) in widget events; the plain index
// when the position is a property row/column or has no tuple
export const cellIds = (data: PivotData, i: number, j: number, propertyRows: number, propertyColumns: number) => {
  const row = data.rows?.[j - propertyRows]
  const column = data.columns?.[i - propertyColumns]
  return {
    rowId: (Array.isArray(row) && row[row.length - 1]?.UName) || String(j),
    colId: (Array.isArray(column) && column[column.length - 1]?.UName) || String(i),
  }
}
