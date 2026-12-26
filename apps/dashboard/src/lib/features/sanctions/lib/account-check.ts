/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateSanctionsAppeal,
	SanctionsAccountCheckState,
	SanctionsAppealDecision,
} from '@snapflow/api-client';
import { SANCTIONS_APPEAL_TEXT_MAX_LENGTH } from '@snapflow/schemas/billing/constants/compliance-text.constants';
import * as z from 'zod';

const APPEAL_REQUIRED = 'Tell us why the account is not the listed party';

export const ACCOUNT_CHECK_COPY = {
	[SanctionsAccountCheckState.Locked]: {
		title: 'This account cannot be used',
		description:
			'Snapflow is required by law to stop service and hold payouts. If this is an error, tell us below and a person reviews it.',
	},
	[SanctionsAccountCheckState.Review]: {
		title: 'We need to check your details',
		description:
			'Payments and payouts are paused while a person checks your details. We emailed the organization owners what to send and the deadline. You can answer below.',
	},
	[SanctionsAccountCheckState.Clear]: {
		title: 'No open check',
		description:
			'Your account is not under review. Past requests are listed below.',
	},
} as const satisfies Record<
	SanctionsAccountCheckState,
	{ title: string; description: string }
>;

export const SANCTIONS_APPEAL_DECISION_LABEL = {
	[SanctionsAppealDecision.Upheld]: 'Accepted',
	[SanctionsAppealDecision.Rejected]: 'Rejected',
} as const satisfies Record<SanctionsAppealDecision, string>;

export const SANCTIONS_APPEAL_PENDING_LABEL = 'Waiting for review';

export const EMPTY_SANCTIONS_APPEAL: CreateSanctionsAppeal = { text: '' };

export const sanctionsAppealSchema = z.object({
	text: z
		.string()
		.trim()
		.min(1, APPEAL_REQUIRED)
		.max(SANCTIONS_APPEAL_TEXT_MAX_LENGTH),
});
