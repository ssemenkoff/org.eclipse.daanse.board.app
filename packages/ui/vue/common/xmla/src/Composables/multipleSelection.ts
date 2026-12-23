/*********************************************************************
 * Copyright (c) 2025 Contributors to the Eclipse Foundation.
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


import { watch, type Ref } from "vue";

export interface Selection {
  selectAll: Ref<boolean>;
  selectedItems: Ref<any[]>;
  deselectedItems: Ref<any[]>;
  setSelectAll: () => void;
  changeSelection: (node: any) => void;
  /** Told of every member found, and what it stands under. */
  learn: (member: any, parent?: string) => void;
}

/**
 * What the found members show of the filter's selection. The selection is
 * the whole tree's, not one of its own: a member ticked in the results of a
 * search is ticked in the tree, and stays so when the search is cleared.
 */
export function useMultipleSelection(tree: Ref<any[]>, selection: Selection) {
  const { selectAll, selectedItems, deselectedItems } = selection;

  function computeSelection(treeNode: any, parentSelected: boolean) {
    const among = (items: any[]) => items.some((e) => treeNode.UName === e.UName);
    treeNode.selected = parentSelected ? !among(deselectedItems.value) : among(selectedItems.value);
    treeNode.children?.forEach((childNode: any) => computeSelection(childNode, treeNode.selected));
  }

  function runCalculations() {
    tree.value.forEach((treeNode: any) => computeSelection(treeNode, selectAll.value));
  }

  watch([selectAll, selectedItems, deselectedItems], runCalculations);

  return { runCalculations };
}
