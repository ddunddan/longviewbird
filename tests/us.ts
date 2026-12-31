import { initial } from '../src/demo.ts'
import { shareHash } from '../src/share.ts'

/**
 * Opens VOO 60% and QQQ 40% in a general account. The site itself starts with
 * Korean funds; these tests check the rules for funds listed in the US.
 */
export const us = '/' + shareHash({ kind: 'plan', plan: initial })
/** One Korean fund in a general account for ten years. */
export const korean =
  '/' +
  shareHash({
    kind: 'plan',
    plan: { ...initial, holdings: [{ id: 'A133690', weight: 100 }] },
  })
