/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type SanctionsAccountCheck,
	SanctionsAccountCheckState,
} from '@snapflow/api-client';
import type { NoticeTone } from '#lib/components/ui/notice-tone.ts';
import { ACCOUNT_CHECK_COPY } from '#lib/features/sanctions/lib/account-check.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import {
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
} from './attention-item.ts';

export const ACCOUNT_CHECK_ATTENTION_ID = 'account-check';

type OpenCheckState = Exclude<
	SanctionsAccountCheckState,
	typeof SanctionsAccountCheckState.Clear
>;

const OPEN_CHECK = {
	[SanctionsAccountCheckState.Locked]: {
		tone: 'error',
		description:
			'Snapflow is required by law to stop service and hold payouts. If this is an error, ask us to correct it on the Account check page.',
	},
	[SanctionsAccountCheckState.Review]: {
		tone: 'warning',
		description:
			'Payments and payouts are paused while a person checks your details. Snapflow emailed the organization owners what to send and the deadline, and you can answer on the Account check page.',
	},
} as const satisfies Record<
	OpenCheckState,
	{ tone: NoticeTone; description: string }
>;

export function accountCheckAttentionItem(
	check: SanctionsAccountCheck | undefined,
	hosting: boolean
): AttentionItem | null {
	if (!check || check.state === SanctionsAccountCheckState.Clear) return null;
	return {
		id: ACCOUNT_CHECK_ATTENTION_ID,
		area: hosting ? AttentionArea.Payouts : AttentionArea.Billing,
		severity: AttentionSeverity.Blocking,
		tone: OPEN_CHECK[check.state].tone,
		title: ACCOUNT_CHECK_COPY[check.state].title,
		description: OPEN_CHECK[check.state].description,
		action: {
			label: 'Open account check',
			href: resolvePath(Path.ACCOUNT_CHECK),
		},
		global: true,
	};
}
