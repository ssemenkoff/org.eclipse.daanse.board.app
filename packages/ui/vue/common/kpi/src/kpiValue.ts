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

/** A KPI's number: the server sends numbers as text, 1.2609503E7 among them. */
export function numberOf(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

/**
 * How a status or a trend stands. A KPI says it from -1 to 1: 0 is neither
 * good nor bad, and nothing at all is not bad either.
 */
export function standingOf(value: unknown): 'good' | 'even' | 'bad' | null {
  const number = numberOf(value)
  if (number === null) return null
  return number > 0.5 ? 'good' : number < -0.5 ? 'bad' : 'even'
}
