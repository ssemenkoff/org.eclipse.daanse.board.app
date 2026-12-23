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

import type { LangiumDocument } from 'langium'
import { DefaultCompletionProvider, type CompletionProviderOptions } from 'langium/lsp'
import {
  CompletionItemKind,
  CompletionList,
  InsertTextFormat,
  Range,
  TextEdit,
  type CancellationToken,
  type CompletionItem,
  type CompletionParams,
} from 'vscode-languageserver'
import { isInComment } from '../mdx-comments.js'
import {
  functionDisplayName,
  functionNames,
  lookupFunction,
  type MdxFunctionCategory,
  type MdxFunctionSignature,
} from './mdx-functions.js'

const POSTFIX_CATEGORIES = new Set<MdxFunctionCategory>([
  'navigation',
  'member',
  'metadata',
])
const POSTFIX_EXTRAS = new Set(['MEMBERS'])

/** A line without its finished names and strings: an apostrophe or a // inside one opens nothing. */
const withoutQuoted = (line: string) => line.replace(/\[(?:[^\]]|\]\])*\]|'(?:[^']|'')*'|"(?:[^"]|"")*"/g, '')

function allowedInPostfix(
  name: string,
  signature: MdxFunctionSignature,
): boolean {
  return POSTFIX_CATEGORIES.has(signature.category) || POSTFIX_EXTRAS.has(name)
}

function arityLabel(signature: MdxFunctionSignature): string {
  const { minArgs, maxArgs } = signature
  if (maxArgs === 0) {
    return 'no arguments'
  }
  if (maxArgs === undefined) {
    return `${minArgs}+ args`
  }
  if (minArgs === maxArgs) {
    return minArgs === 1 ? '1 arg' : `${minArgs} args`
  }
  return `${minArgs}–${maxArgs} args`
}

export class MdxCompletionProvider extends DefaultCompletionProvider {
  // The dot opens the list: what follows `[Gender].[Gender].` is where the
  // postfix functions are, and nothing offered them until a letter was typed.
  override readonly completionOptions: CompletionProviderOptions = {
    triggerCharacters: ['.'],
  }

  override async getCompletion(
    document: LangiumDocument,
    params: CompletionParams,
    cancelToken?: CancellationToken,
  ): Promise<CompletionList | undefined> {
    // A comment is prose: Enter at the end of a line would put a keyword into it.
    if (isInComment(document.textDocument.getText(), document.textDocument.offsetAt(params.position))) {
      return CompletionList.create([], false)
    }
    const list = await super.getCompletion(document, params, cancelToken)
    const functions = this.functionCompletions(document, params)
    // The parser also takes a few keywords for names after a dot; nobody means `[Drink].CUBE`.
    const parsed = (list?.items ?? []).filter(
      item => item.kind !== CompletionItemKind.Keyword || !this.isAfterDot(document, params),
    )
    const items = [...parsed, ...functions].map(item =>
      this.replacingTheWholeWord(item, document, params),
    )
    return CompletionList.create(items, list?.isIncomplete ?? false)
  }

  /**
   * A completion accepted inside a word replaces the whole word. The edits
   * ended at the caret, so `WH|ERE` plus WHERE made `WHEREERE`.
   */
  protected replacingTheWholeWord(
    item: CompletionItem,
    document: LangiumDocument,
    params: CompletionParams,
  ): CompletionItem {
    const edit = item.textEdit
    if (!edit || !TextEdit.is(edit)) return item
    const { end } = edit.range
    if (end.line !== params.position.line || end.character !== params.position.character) return item
    const offset = document.textDocument.offsetAt(params.position)
    const tail = /^\w*/.exec(document.textDocument.getText().slice(offset))?.[0] ?? ''
    if (!tail) return item
    return {
      ...item,
      textEdit: TextEdit.replace(
        Range.create(edit.range.start, { line: end.line, character: end.character + tail.length }),
        edit.newText,
      ),
    }
  }

  protected isAfterDot(document: LangiumDocument, params: CompletionParams): boolean {
    const offset = document.textDocument.offsetAt(params.position)
    return /\.\s*\w*$/.test(document.textDocument.getText().slice(0, offset))
  }

  protected functionCompletions(
    document: LangiumDocument,
    params: CompletionParams,
  ): CompletionItem[] {
    const text = document.textDocument.getText()
    const offset = document.textDocument.offsetAt(params.position)
    const lineBefore = text.slice(offset - params.position.character, offset)

    if (
      this.isInsideDelimitedName(lineBefore) ||
      this.isInsideStringOrComment(lineBefore)
    ) {
      return []
    }

    const partial = /[A-Za-z_]\w*$/.exec(lineBefore)?.[0] ?? ''
    const preceding = lineBefore
      .slice(0, lineBefore.length - partial.length)
      .at(-1)

    // Immediately after `[` the user is naming a cube object, not calling
    // anything — that position belongs to the metadata completion in the
    // playground, and to nothing at all in the extension.
    if (preceding === '[') {
      return []
    }
    const postfix = preceding === '.'

    const range = Range.create(
      params.position.line,
      params.position.character - partial.length,
      params.position.line,
      params.position.character,
    )

    const items: CompletionItem[] = []
    for (const name of functionNames()) {
      const signature = lookupFunction(name)
      if (!signature || (postfix && !allowedInPostfix(name, signature))) {
        continue
      }
      const label = functionDisplayName(name)
      const detail = signature.discouraged
        ? `${arityLabel(signature)} · discouraged`
        : arityLabel(signature)
      items.push({
        label,
        kind: CompletionItemKind.Function,
        detail,
        insertTextFormat: InsertTextFormat.Snippet,
        // A property-style function takes no parentheses: `.Parent`,
        // never `.Parent()`. After a dot, so does one whose arguments are
        // all optional - `.Members`, not `.Members()`, which the server
        // refuses. The table already says which those are.
        textEdit: TextEdit.replace(
          range,
          signature.maxArgs === 0 || (postfix && signature.minArgs === 0)
            ? label
            : `${label}($0)`,
        ),
      })
    }
    return items
  }

  protected isInsideDelimitedName(lineBefore: string): boolean {
    const withoutEscapes = withoutQuoted(lineBefore).replace(/\]\]/g, '')
    let depth = 0
    for (const character of withoutEscapes) {
      if (character === '[') depth++
      else if (character === ']' && depth > 0) depth--
    }
    return depth > 0
  }

  protected isInsideStringOrComment(lineBefore: string): boolean {
    return /['"]|\/\//.test(withoutQuoted(lineBefore))
  }
}
