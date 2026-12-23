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
import { TimelineSettingsImpl } from '../../../../../ui/vue/widget/timeline/src/gen/TimelineSettingsImpl'
import { RelativeTimeConfigImpl } from '../../../../../ui/vue/widget/timeline/src/gen/RelativeTimeConfigImpl'
import { TimelinesettingsPackage } from '../../../../../ui/vue/widget/timeline/src/gen/TimelinesettingsPackage'
import { fieldsOf, restoreFields, sameFields } from './settingsState'

describe('a settings object held within the settings', () => {
  it('is compared and put back by what is in it, modelled or plain', () => {
    void TimelinesettingsPackage.eINSTANCE
    const modelled = new TimelineSettingsImpl()
    modelled.relativeTime = new RelativeTimeConfigImpl()
    const plain = { relativeTime: { offset: 0 } }
    for (const settings of [modelled, plain] as any[]) {
      settings.relativeTime.offset = 1
      const before = fieldsOf(settings)
      const held = settings.relativeTime
      expect(sameFields(before, fieldsOf(settings))).toBe(true)
      held.offset = 9
      expect(sameFields(before, fieldsOf(settings))).toBe(false)
      restoreFields(settings, before)
      expect(settings.relativeTime).toBe(held)
      expect(held.offset).toBe(1)
    }
  })
})

describe('a setting that follows a variable', () => {
  const following = (reference: string | undefined, value: number) => fieldsOf({ min: { reference, value } })
  it('is the same while the variable moves on, and another once it follows another or none', () => {
    expect(sameFields(following('a', 1), following('a', 2))).toBe(true)
    expect(sameFields(following('a', 1), following('b', 1))).toBe(false)
    expect(sameFields(following('a', 1), following(undefined, 1))).toBe(false)
    expect(sameFields(following(undefined, 1), following(undefined, 2))).toBe(false)
  })
})
