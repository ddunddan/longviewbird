import { initial } from '../src/demo.ts'
import { shareHash } from '../src/share.ts'

/**
 * Opens VOO 60% and QQQ 40% in a general account. The site itself starts with
 * a Korean fund; these tests check the rules for funds listed in the US.
 */
export const us = '/' + shareHash({ kind: 'plan', plan: initial })
