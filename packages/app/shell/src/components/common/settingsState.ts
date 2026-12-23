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
 * The values of a settings object at one moment, and the way back to them:
 * for Discard, and for an undo of what a visit to the dialog changed.
 */
import { plainSettings } from 'org.eclipse.daanse.board.app.ui.vue.composables'

interface FieldState {
  field: unknown
  value?: unknown
  hasValue: boolean
  /** The variable it followed. A value written over it would end that. */
  reference?: unknown
  list?: { entry: unknown; fields?: Fields }[]
  /** What is in it, where it is a part of the settings: it is changed in place. */
  own?: Fields
}
export type Fields = Record<string, FieldState>

function asArray(value: any): unknown[] | undefined {
  if (!value) return undefined
  if (typeof value.toArray === 'function') return value.toArray()
  return Array.isArray(value) ? [...value] : undefined
}

/** Whether an object is a part of the one that holds it, not something it only points to. */
function isPart(field: Record<string, any>, bag: Record<string, any>): boolean {
  if (typeof field.eContainer === 'function') return field.eContainer() === bag
  const prototype = Object.getPrototypeOf(field)
  return prototype === Object.prototype || prototype === null
}

const isObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null

/*
 * By feature: a modelled object keeps its values in private fields, and
 * writing one of those back would put the value in place without the
 * notification that tells the widget - the board kept a discarded view.
 */
export function fieldsOf(bag: Record<string, any>): Fields {
  const fields: Fields = {}
  for (const [key, field] of Object.entries(plainSettings(bag))) {
    const hasValue = isObject(field) && 'value' in field
    const list = asArray(field)
    fields[key] = {
      field,
      hasValue,
      reference: hasValue ? (field as any).reference : undefined,
      value: hasValue ? (field as any).value : undefined,
      list: list?.map((entry) => ({ entry, fields: isObject(entry) ? fieldsOf(entry) : undefined })),
      own: !hasValue && !list && isObject(field) && isPart(field, bag) ? fieldsOf(field) : undefined,
    }
  }
  return fields
}

export function restoreFields(bag: Record<string, any>, fields: Fields) {
  for (const [key, state] of Object.entries(fields)) {
    try {
      // A list is restored in place: the object holding it may be the one
      // the widget reads from, so it must not be swapped for a copy
      if (state.list) {
        const entries = state.list.map(({ entry, fields: own }) => {
          if (own) restoreFields(entry as Record<string, any>, own)
          return entry
        })
        const current = bag[key]
        if (current && typeof current.clear === 'function') {
          current.clear()
          for (const entry of entries) current.add(entry)
        } else if (Array.isArray(current)) {
          current.splice(0, current.length, ...entries)
        }
        continue
      }

      if (state.own) {
        restoreFields(state.field as Record<string, any>, state.own)
        if (bag[key] !== state.field) bag[key] = state.field
        continue
      }

      const current = bag[key]
      const currentHasValue = isObject(current) && 'value' in current

      // Prefer writing through the wrapper that is in place now
      if (state.hasValue && currentHasValue) {
        if (current.reference === state.reference && Object.is(current.value, state.value)) continue
        if (state.reference && typeof current.setTo === 'function') current.setTo(state.reference)
        else current.value = state.value
      }
      else bag[key] = state.field
    } catch {
      // A read-only field cannot have changed either, so nothing is lost
    }
  }
}

/** Whether two such states hold the same: the same objects with the same values in them. */
export function sameFields(left: Fields, right: Fields): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  return [...keys].every((key) => {
    const [a, b] = [left[key], right[key]]
    if (!a || !b) return (a ?? b)?.field === undefined
    if (a.list || b.list) {
      return (
        a.list?.length === b.list?.length &&
        !!a.list?.every((each, at) => {
          const other = b.list![at]
          return each.fields && other.fields ? sameFields(each.fields, other.fields) : Object.is(each.entry, other.entry)
        })
      )
    }
    if (a.own && b.own) return sameFields(a.own, b.own)
    // Following the same variable is the same setting, whatever the variable holds by now.
    if (a.hasValue && b.hasValue) return Object.is(a.reference, b.reference) && (!!a.reference || sameValue(a.value, b.value))
    return a.hasValue === b.hasValue && sameValue(a.field, b.field)
  })
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!isObject(a) || !isObject(b)) return false
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}
