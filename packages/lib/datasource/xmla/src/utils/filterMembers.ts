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

interface FilterItem {
  UName: string
  /** Its level; a selection stored by an older version may lack it. */
  LNum?: string | number
}

/** An axis filter as the filter dialog leaves it. */
export interface AxisFilter {
  multipleChoise?: boolean
  selectAll?: boolean
  selectedItem?: FilterItem
  selectedItems?: FilterItem[]
  deselectedItems?: FilterItem[]
}

function byLevel(items: FilterItem[]): FilterItem[][] {
  const levels = [] as FilterItem[][]
  for (const item of items) {
    // Without a level, as deep as its name is long: the order top down is all that counts.
    const level = item.LNum === undefined || item.LNum === '' ? (item.UName.match(/\[(?:[^\]]|\]\])*\]/g) ?? []).length : Number(item.LNum)
    ;(levels[level] ??= []).push(item)
  }
  return levels
}

/**
 * Whether an axis filter says anything. Switched on with nothing chosen it
 * does not, and the set it would make - Intersect({}, ) - is refused.
 */
export function isFiltering(filter: (AxisFilter & { enabled?: boolean }) | undefined | null): boolean {
  if (!filter?.enabled) return false
  return !!(filter.selectAll || (filter.multipleChoise ? filter.selectedItems?.length : filter.selectedItem?.UName))
}

/**
 * The members an axis filter lets through, before VisualTotals: the ones
 * selected with their ancestors and descendants, less the subtrees taken
 * out - level by level, top down, so a child picked again under a parent
 * taken out comes back.
 *
 * "Select all" starts from the whole hierarchy. The client this code came
 * from fetched the root members for that start, and the call did not
 * survive the move here: the exceptions became the whole set, and "all but
 * F" let through F's subtree alone.
 */
export function filterMembers(filter: AxisFilter, hierarchyUniqueName: string): string {
  const selected = filter.multipleChoise
    ? filter.selectedItems ?? []
    : [filter.selectedItem].filter((item): item is FilterItem => !!item)
  const selectedLevels = byLevel(selected)
  const deselectedLevels = byLevel(filter.deselectedItems ?? [])

  /*
   * Told as what is under the top, not as .Members: that list is one the
   * server keeps, and Mondrian writes the totals of VisualTotals into the
   * members it keeps. In the same session a member then had no children,
   * and one below it was not found at all.
   */
  let members = filter.selectAll ? `AddCalculatedMembers({Descendants({${hierarchyUniqueName}.Levels(0).Members})})` : ''
  const depth = Math.max(selectedLevels.length, deselectedLevels.length)
  for (let i = 0; i < depth; i++) {
    if (selectedLevels[i]) {
      const added = selectedLevels[i].map(e => `Ascendants(${e.UName}), Descendants(${e.UName})`).join(',')
      members = members ? `Union({${added}}, {${members}})` : `{${added}}`
    }
    if (deselectedLevels[i]) {
      const removed = deselectedLevels[i].map(e => `Descendants(${e.UName})`).join(',')
      members = members ? `Except({${members}}, {${removed}})` : `{${removed}}`
    }
  }

  if (filter.selectAll) return members
  const picked = selected.map(e => `Ascendants(${e.UName}), Descendants(${e.UName})`).join(',')
  return `Intersect({${picked}}, ${members})`
}

/**
 * The members a filter outside the axes adds up, or undefined where it
 * filters nothing: everything is selected, or nothing is.
 *
 * Each member once, and none beside its own parent: they are aggregated.
 * What is selected stands for all under it. Where something is taken out of
 * that, the parent no longer does, and the leaves are taken instead.
 */
export function aggregatedMembers(filter: AxisFilter, hierarchyUniqueName: string): string | undefined {
  const selected = filter.selectedItems ?? []
  const deselected = filter.deselectedItems ?? []
  if (!filter.selectAll && !selected.length) return undefined
  if (!deselected.length) {
    if (filter.selectAll) return undefined
    const members = [...new Set(selected.map(e => e.UName))].join(',')
    if (byLevel(selected).filter(Boolean).length < 2) return members
    // Of a member and one above it, the one above counts: it adds up the other.
    return `Filter({${members}}, Count(Intersect(Ascendants(${hierarchyUniqueName}.CurrentMember), {${members}})) = 1)`
  }

  /*
   * Taken out with all under it, and put back as the leaves it has: Mondrian
   * finds no leaves under a leaf, not even the member itself, so asking for
   * them there neither took it out nor put it in.
   */
  const allLeaves = `Descendants({${hierarchyUniqueName}.Levels(0).Members}, , LEAVES)`
  const under = (items: FilterItem[]) => items.map(e => `Descendants(${e.UName})`).join(',')
  const selectedLevels = byLevel(selected)
  const deselectedLevels = byLevel(deselected)
  let members = filter.selectAll ? allLeaves : ''
  for (let i = 0; i < Math.max(selectedLevels.length, deselectedLevels.length); i++) {
    if (selectedLevels[i]) {
      const added = `Intersect({${under(selectedLevels[i])}}, {${allLeaves}})`
      members = members ? `Union({${members}}, {${added}})` : added
    }
    if (deselectedLevels[i] && members) members = `Except({${members}}, {${under(deselectedLevels[i])}})`
  }
  return members
}
