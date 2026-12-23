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
import { getCell, parseCellset, type Cellset } from './Cellset'
import { tabularColumns } from './Tabular'
import { toLegacyEnvelope } from './legacyEnvelope'
import { parseRequestToTable } from './MdxRequestHelper'
import { pivotSlice } from './PivotSlice'
import { readCellset, toChartData, toDataTable, toPivotTable } from './transform'
import sales from './__fixtures__/sales-4-axes.json'

const member = (hierarchy: string, unique: string, caption: string) =>
  `<Member Hierarchy="${hierarchy}"><UName>${unique}</UName><Caption>${caption}</Caption><LName>${hierarchy}.[L]</LName><LNum>0</LNum></Member>`
const cell = (ordinal: number, value: number) =>
  `<Cell CellOrdinal="${ordinal}"><Value xsi:type="xsd:double">${value}</Value><FmtValue>${value}</FmtValue></Cell>`

/*
 * SELECT {[Measures].[Unit Sales], [Measures].[Store Sales]} ON 0,
 *        {[Time].[1997], [Time].[1998]} ON 1 FROM [Sales]
 * as the server sends it - the text XmlaClient.execute hands back.
 */
const XML =
  '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
  '<ExecuteResponse xmlns="urn:schemas-microsoft-com:xml-analysis"><return>' +
  '<root xmlns="urn:schemas-microsoft-com:xml-analysis:mddataset" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">' +
  '<OlapInfo><AxesInfo><AxisInfo name="Axis0"><HierarchyInfo name="[Measures]"/></AxisInfo><AxisInfo name="Axis1"><HierarchyInfo name="[Time]"/></AxisInfo></AxesInfo></OlapInfo>' +
  '<Axes>' +
  '<Axis name="Axis0"><Tuples>' +
  `<Tuple>${member('[Measures]', '[Measures].[Unit Sales]', 'Unit Sales')}</Tuple>` +
  `<Tuple>${member('[Measures]', '[Measures].[Store Sales]', 'Store Sales')}</Tuple>` +
  '</Tuples></Axis>' +
  '<Axis name="Axis1"><Tuples>' +
  `<Tuple>${member('[Time]', '[Time].[1997]', '1997')}</Tuple>` +
  `<Tuple>${member('[Time]', '[Time].[1998]', '1998')}</Tuple>` +
  '</Tuples></Axis>' +
  '</Axes>' +
  `<CellData>${cell(0, 10)}${cell(1, 20)}${cell(2, 30)}${cell(3, 40)}</CellData>` +
  '</root></return></ExecuteResponse></soap:Body></soap:Envelope>'

/* An answer of rows, as DRILLTHROUGH or a DMV statement gives. */
const ROWS_XML =
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
  '<ExecuteResponse xmlns="urn:schemas-microsoft-com:xml-analysis"><return><root xmlns="urn:schemas-microsoft-com:xml-analysis:rowset">' +
  '<row><CUBE_NAME>Sales</CUBE_NAME><CUBE_TYPE>CUBE</CUBE_TYPE></row>' +
  '<row><CUBE_NAME>HR</CUBE_NAME><CUBE_TYPE>CUBE</CUBE_TYPE></row>' +
  '</root></return></ExecuteResponse></soap:Body></soap:Envelope>'

/* What the designer passes for the same statement: rows and columns named, no properties. */
const DESIGNER = {
  rows: [{ HIERARCHY_UNIQUE_NAME: '[Time]' }],
  columns: [{ HIERARCHY_UNIQUE_NAME: '[Measures]' }],
  measures: [],
  properties: [],
  showRowsProperties: false,
  showColumnsProperties: false,
}

describe('an answer at hand', () => {
  it('is read from the text the client hands back, the envelope, or a cellset alike', () => {
    const fromText = readCellset(XML)!
    expect(fromText.axes.map(a => a.positions.map(p => p.label))).toEqual([
      ['Unit Sales', 'Store Sales'],
      ['1997', '1998'],
    ])
    expect(readCellset(toLegacyEnvelope(XML))).toEqual(fromText)
    expect(readCellset(fromText)).toBe(fromText)
  })

  it('has no cellset when it holds rows', () => {
    expect(readCellset(ROWS_XML)).toBeNull()
  })
})

describe('toChartData', () => {
  it('draws a category per row and a series per column tuple, in the order of the tuples', () => {
    const chart = toChartData(XML)
    expect(chart.labels).toEqual(['1997', '1998'])
    // The n-th dataset is the n-th tuple: what seriesSettings[].seriesIndex points at.
    expect(chart.datasets.map(d => d.label)).toEqual(['Unit Sales', 'Store Sales'])
    expect(chart.datasets.map(d => d.data)).toEqual([
      [10, 30],
      [20, 40],
    ])
  })

  it('turns with categoriesAxis columns', () => {
    const chart = toChartData(XML, { categoriesAxis: 'columns' })
    expect(chart.labels).toEqual(['Unit Sales', 'Store Sales'])
    expect(chart.datasets.map(d => [d.label, d.data])).toEqual([
      ['1997', [10, 20]],
      ['1998', [30, 40]],
    ])
  })

  it('gives each series its own colour, as the board does', () => {
    const [first, second] = toChartData(XML).datasets
    expect(first!.backgroundColor).not.toBe(second!.backgroundColor)
  })

  it('reads one slice of an answer with more than two axes', () => {
    const cellset = parseCellset(sales) as Cellset
    const chart = toChartData(cellset, { slice: { axis2: 1, axis3: 2 } })
    expect(chart.labels).toHaveLength(cellset.axes[1]!.positions.length)
    expect(chart.datasets).toHaveLength(cellset.axes[0]!.positions.length)
  })
})

describe('toPivotTable', () => {
  it('gives the table the designer gets for the same statement, without its settings', () => {
    const cellset = readCellset(XML)!
    const table = toPivotTable(XML)
    expect(table).toMatchObject(pivotSlice(cellset, { axis2: 0, axis3: 0 }, DESIGNER))
    // Nothing expanded yet, and no navigator for two axes.
    expect(table.tableState).toEqual({ rowsExpandedMembers: [], rowsDrilldownMembers: [], columnsExpandedMembers: [], columnsDrilldownMembers: [] })
    expect(table.cellset).toBeUndefined()
  })

  it('carries the members the page keeps expanded', () => {
    const expanded = [{ UName: '[Time].[1997]' }]
    expect(toPivotTable(XML, { expanded: { rowsExpandedMembers: expanded } }).tableState.rowsExpandedMembers).toEqual(expanded)
  })

  it('hands over an answer of four axes whole, with the slice asked for ready-made, as the XMLA store does', () => {
    const cellset = parseCellset(sales) as Cellset
    const slice = { axis2: 2, axis3: 1 }
    const table = toPivotTable(sales, { slice })
    expect(table).toMatchObject(pivotSlice(cellset, slice, DESIGNER))
    expect(table.cellset).toEqual(cellset)
    expect(table.sliceParams).toMatchObject({ rows: [], columns: [] })
    expect(table.axisMetadata).toEqual({ levels: [], dimensions: [] })
  })
})

describe('toDataTable', () => {
  it('reads a cellset as the XMLA store does', () => {
    expect(toDataTable(XML)).toEqual(parseRequestToTable(toLegacyEnvelope(XML), 0))
    expect(toDataTable(XML, { mainAxis: 1 })).toEqual(parseRequestToTable(toLegacyEnvelope(XML), 1))
  })

  it('gives an answer of rows as the table it is', () => {
    const table = toDataTable(ROWS_XML)
    expect(table.headers).toEqual(['CUBE_NAME', 'CUBE_TYPE'])
    expect(table.rows).toEqual([
      ['Sales', 'CUBE'],
      ['HR', 'CUBE'],
    ])
  })

  it('cuts a parsed cellset of more axes to one slice', () => {
    const cellset = parseCellset(sales) as Cellset
    const table = toDataTable(cellset, { slice: { axis2: 0, axis3: 0 } })
    expect(table.rows).toHaveLength(cellset.axes[0]!.positions.length)
  })
})

describe('a cell of an answer', () => {
  const answer = (cells: string) => readCellset(XML.replace(/<CellData>.*<\/CellData>/, `<CellData>${cells}</CellData>`))!

  it('is a text where the server says so, or names no type', () => {
    const cellset = answer(
      '<Cell CellOrdinal="0"><Value xsi:type="xsd:string">007</Value><FmtValue>007</FmtValue></Cell>' +
        '<Cell CellOrdinal="1"><Value>1e5</Value><FmtValue>1e5</FmtValue></Cell>' +
        '<Cell CellOrdinal="2"><Value xsi:type="xsd:short">12</Value><FmtValue>12</FmtValue></Cell>',
    )
    expect([[0, 0], [1, 0], [0, 1]].map(at => getCell(cellset, at)!.value)).toEqual(['007', '1e5', 12])
  })

  it('is shown where only its text was sent', () => {
    const cell = getCell(answer('<Cell CellOrdinal="0"><FmtValue>nothing</FmtValue></Cell>'), [0, 0])
    expect(cell).toMatchObject({ value: 'nothing', formatted: 'nothing' })
  })
})

describe('the columns of rows', () => {
  it('include one the statement names and no row has a value for', () => {
    const element = (name: string) => ({ __attrs: { name } })
    const root = { schema: { complexType: [{ __attrs: { name: 'row' }, sequence: { element: ['NAME', 'EXPRESSION', 'OTHER'].map(element) } }] } }
    const response = { Body: { ExecuteResponse: { return: { root } } } }
    expect(tabularColumns(response, [{ NAME: 'a' }], 'SELECT [NAME], [EXPRESSION] FROM $SYSTEM.X')).toEqual(['NAME', 'EXPRESSION'])
  })
})

describe('the labels of a chart', () => {
  it('tell two members of one caption apart as the grid does', () => {
    const twice = XML.replace('[Time].[1997]', '[Time].[1997].[Q1]').replace('[Time].[1998]', '[Time].[1998].[Q1]').replace(/<Caption>199\d</g, '<Caption>Q1<')
    expect(toChartData(twice).labels).toEqual(['1997 › Q1', '1998 › Q1'])
  })
})

describe('a table of an answer that is not all numbers', () => {
  const answer = (body: string) => toLegacyEnvelope(XML.replace(/<Axes>.*<\/CellData>/, body))
  const axis = (name: string, tuples: string[]) => `<Axis name="${name}"><Tuples>${tuples.map(tuple => `<Tuple>${tuple}</Tuple>`).join('')}</Tuples></Axis>`
  const years = axis('Axis0', [member('[Time]', '[Time].[1997]', '1997')])

  it('gives the one number of a statement without axes, under its measure', () => {
    const slicer = axis('SlicerAxis', [member('[Measures]', '[Measures].[Store Sales]', 'Store Sales') + member('[Gender]', '[Gender].[F]', 'F')])
    const table = parseRequestToTable(answer(`<Axes>${slicer}</Axes><CellData>${cell(0, 280226.21)}</CellData>`))
    expect(table.headers).toEqual(['Caption', 'Store Sales'])
    expect(table.rows).toEqual([['Store Sales', '280226.21']])
  })

  it('heads the column of a one-axis statement with its WHERE, the name saved settings know', () => {
    const headed = (members: string[]) =>
      parseRequestToTable(answer(`<Axes>${years}${axis('SlicerAxis', [members.join('')])}</Axes><CellData>${cell(0, 7)}</CellData>`)).headers[1]
    const sales = member('[Measures]', '[Measures].[Store Sales]', 'Store Sales')
    expect(headed([member('[Store]', '[Store].[USA].[CA]', 'CA')])).toBe('CA')
    expect(headed([sales, member('[Store]', '[Store].[USA]', 'USA')])).toBe('Store Sales - USA')
    // Analysis Services lists every hierarchy of the cube there.
    expect(headed([sales, ...Array.from({ length: 20 }, (_, i) => member(`[H${i}]`, `[H${i}].[All]`, 'All'))])).toBe('Store Sales')
  })

  it('keeps the names of the rows beside a measure that is called Caption', () => {
    const columns = axis('Axis1', [member('[Measures]', '[Measures].[Caption]', 'Caption')])
    const table = parseRequestToTable(answer(`<Axes>${years}${columns}</Axes><CellData>${cell(0, 7)}</CellData>`))
    expect(table.headers).toEqual(['Caption', 'Caption (2)'])
    expect(table.items).toEqual([{ Caption: '1997', 'Caption (2)': '7' }])
  })

  it('writes a failed cell as every view does, and a text as it was sent', () => {
    const columns = axis('Axis1', [member('[Measures]', '[Measures].[A]', 'A'), member('[Measures]', '[Measures].[B]', 'B')])
    const failed = '<Cell CellOrdinal="0"><Value><Error><ErrorCode>1</ErrorCode><Description>no</Description></Error></Value></Cell>'
    const text = '<Cell CellOrdinal="1"><Value xsi:type="xsd:string">1E5</Value></Cell>'
    const table = parseRequestToTable(answer(`<Axes>${years}${columns}</Axes><CellData>${failed}${text}</CellData>`))
    expect(table.rows).toEqual([['1997', '#Error', '1E5']])
  })

  it('tells members of one caption apart by their keys, and still says the caption', () => {
    const columns = axis('Axis1', [member('[Measures]', '[Measures].[A]', 'A')])
    const jersey = (key: number) => member('[Product].[Product]', `[Product].[Product].&amp;[${key}]`, 'Jersey, L')
    const table = parseRequestToTable(
      answer(`<Axes>${axis('Axis0', [jersey(232), jersey(233)])}${columns}</Axes><CellData>${cell(0, 1)}${cell(1, 2)}</CellData>`),
    )
    expect(table.rows.map((row: unknown[]) => row[0])).toEqual(['Jersey, L (232)', 'Jersey, L (233)'])
  })
})
