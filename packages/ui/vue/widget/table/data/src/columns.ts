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
 * The columns of an answer, in its own order.
 *
 * The answer says it in `headers`. The keys of a record do not: a key that
 * reads as a whole number - a year - comes before every other, so 1998 and
 * 1997 after a caption would show as 1997, 1998, caption.
 */
export function columnsOf(answer: { headers?: unknown; items?: unknown } | null | undefined): string[] {
  // Of every row: joined from two sources, the first may lack what the second brings.
  const keys = [...new Set((Array.isArray(answer?.items) ? answer.items : []).flatMap(row => Object.keys(row ?? {})))]
  const there = new Set(keys)
  const named = Array.isArray(answer?.headers) ? answer.headers.map(String).filter(name => there.has(name)) : []
  return [...new Set([...named, ...keys])]
}
