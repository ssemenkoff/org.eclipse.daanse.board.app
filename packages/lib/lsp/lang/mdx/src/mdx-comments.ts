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
 * Whether a place in a statement lies in a comment: `--` or `//` to the end
 * of the line, or between the two marks of a block. Read from the start,
 * since the marks mean nothing inside a name or a string - and a string or
 * a name may run over several lines.
 */
export function isInComment(text: string, offset: number): boolean {
  let at = 0
  while (at < offset) {
    const two = text.slice(at, at + 2)
    if (two === '--' || two === '//') {
      const end = text.indexOf('\n', at)
      if (end < 0 || end >= offset) return true
      at = end + 1
    } else if (two === '/*') {
      const end = text.indexOf('*/', at + 2)
      if (end < 0 || end + 2 > offset) return true
      at = end + 2
    } else if (text[at] === "'" || text[at] === '"' || text[at] === '[') {
      const close = text[at] === '[' ? ']' : text[at]
      at += 1
      while (at < text.length && (text[at] !== close || text[at + 1] === close)) at += text[at] === close ? 2 : 1
      at += 1
    } else {
      at += 1
    }
  }
  return false
}
