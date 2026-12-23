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

import {
  identifier,
  type VariableRepository,
} from 'org.eclipse.daanse.board.app.lib.api.variable'
import { ref, computed, getCurrentScope, inject, onScopeDispose, type ComputedRef } from 'vue'
import { Variable } from 'org.eclipse.daanse.board.app.lib.variables'
import { type PageContextServiceI, identifier as PAGE_CONTEXT_SERVICE } from 'org.eclipse.daanse.board.app.lib.api.pagecontext'

export function useVariableRepository() {
  let variableRepositoryFound = false
  /* Counts the changes; two within a millisecond are two. */
  const changes = ref(0)

  const variableRepository = inject<VariableRepository>(identifier)
  if (!variableRepository) {
    throw new Error('VariableRepository not provided')
  }
  variableRepositoryFound = true

  let pageContextService: PageContextServiceI | null = null
  try {
    pageContextService = inject<PageContextServiceI>(PAGE_CONTEXT_SERVICE)!
  } catch (e) {
    // PageContextService might not be available in all contexts
    console.warn('PageContextService not available for variable resolution')
  }

  const subscriptionFn = () => {
    changes.value++
  }

  /*
   * One text that follows the variables it names. Each has its own list and
   * its own listener: shared, resolving one text let go of the variables of
   * the text before it, and of two settings only the last still followed.
   */
  const follower = () => {
    const connectedVariables = [] as Variable[]
    const changed = () => subscriptionFn()
    let told = () => {}
    const letGo = () => {
      for (const variable of connectedVariables) {
        variable.unsubscribe(changed)
        variable.unsubscribe(told)
      }
      connectedVariables.length = 0
    }
    if (getCurrentScope()) onScopeDispose(letGo)

    return (templateValue: string, subscription = () => {}): string => {
      // Whoever computes with the text computes again when one of its variables changes.
      void changes.value
      // Regex pattern to find variables in format {{ _variableName }}
      // This matches:
      // 1. Double curly brackets with optional whitespace
      // 2. Underscore (in capture group 1) followed by alphanumeric characters and/or underscores (capture group 2)
      // 3. Closing double curly brackets with optional whitespace
      const regex = /\{\s*([a-zA-Z0-9_]+)\s*\}/g
      letGo()
      told = subscription

      // Find all matches in the template
      const matches = [...templateValue.matchAll(regex)]

      // Extract variable names from matches (without the underscore)
      const listOfVariables = matches.map(match => match[1])

      // Process the template by replacing variables with their values
      let result = templateValue

      // Replace each variable placeholder with its actual value
      for (const varName of listOfVariables) {
        try {
          let variable = undefined;
          try{
            // Try context-aware variable resolution first
            const currentPageId = pageContextService?.getCurrentPageId()
            variable = variableRepository.getVariableWithContext ?
              variableRepository.getVariableWithContext(varName, currentPageId) :
              variableRepository.getVariable(varName)
          }catch (e){
            console.error(e)
          }


          if (variable) {
            variable.subscribe(changed)
            variable.subscribe(subscription)
            connectedVariables.push(variable)
            const value = variable.value

            // If variable exists, replace all instances of its placeholder with the underscore in template
            const variableRegex = new RegExp(
              `\\{\\s*${varName}\\s*\\}`,
              'g',
            )
            result = result.replace(variableRegex, String(value))
          }
        } catch (error) {
          console.warn(`Error resolving variable ${varName}:`, error)
        }
      }

      return result
    }
  }

  const calculateValue = follower()

  const wrapParameters = (
    parameters: Record<string, ComputedRef<any>>,
  ): Record<string, any> => {
    const wrappedParameters: Record<string, any> = {}
    for (const [key, value] of Object.entries(parameters)) {
      try{
        const resolve = follower()
        const computedValue = computed(() => {
          if (value){
            return resolve(value.value + '')
          }else {
            return value
          }

        })
        wrappedParameters[key] = computedValue
      }catch (r){
        console.log(r);
      }

    }
    return wrappedParameters
  }

  return {
    calculateValue,
    wrapParameters,
  }
}
