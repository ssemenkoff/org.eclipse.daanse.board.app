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

// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

let start: (client: unknown) => void
const started = new Promise(resolve => (start = resolve))
vi.mock('org.eclipse.daanse.board.app.lib.lsp.core', () => ({ startLanguageClient: () => started }))
vi.mock('@codemirror/lsp-client', () => ({ formatDocument: () => true, languageServerSupport: () => [] }))

import { createEditor } from '../src/editor/editor-service.js'

describe('createEditor', () => {
  it('builds no view for a component gone while the server was starting', async () => {
    const [gone, here] = [document.createElement('div'), document.createElement('div')]
    const language = { id: 'test', support: () => [] } as any
    let mounted = true
    const first = createEditor({ parent: gone, language, uri: 'inmemory://a', text: '', wanted: () => mounted })
    const second = createEditor({ parent: here, language, uri: 'inmemory://a', text: 'SELECT' })
    mounted = false
    start({})

    expect(await first).toBeUndefined()
    expect(gone.childElementCount).toBe(0)
    const editor = await second
    expect(editor!.view.state.doc.toString()).toBe('SELECT')
    editor!.destroy()
  })
})
