/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ContractTerminationKind } from '../enums/contract-termination-kind.enum';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';

export const CONTRACT_TERMINATION_ROUTE = 'legal/contract-terminations';

export const ContractTerminationEvents = {
	CONFIRM_LINK: 'contract-termination.confirm-link',
	ACKNOWLEDGE: 'contract-termination.acknowledge',
} as const;

export const CONTRACT_TERMINATION = {
	LINK_PURPOSE: 'contract-termination-confirm',
	JOB: 'contract-termination-deletion',
	LOCK_TTL_SECONDS: 300,
} as const;

export function contractTerminationRequestKey(
	userId: string,
	requestedAt: number
): string {
	return `${CONTRACT_TERMINATION.LINK_PURPOSE}/${userId}/${requestedAt}`;
}

export const CONTRACT_TERMINATION_ACCEPTANCE_KIND = {
	[ContractTerminationKind.WITHDRAWAL]: LegalAcceptanceKind.CONTRACT_WITHDRAWAL,
	[ContractTerminationKind.CANCELLATION]:
		LegalAcceptanceKind.CONTRACT_CANCELLATION,
} as const satisfies Record<ContractTerminationKind, LegalAcceptanceKind>;

export const CONTRACT_TERMINATION_COPY = {
	[ContractTerminationKind.WITHDRAWAL]: {
		noun: 'withdrawal from the contract',
		confirmSubject: 'Confirm your withdrawal from the contract',
		confirmAction: 'Confirm withdrawal',
		acknowledgedSubject: 'We received your withdrawal from the contract',
	},
	[ContractTerminationKind.CANCELLATION]: {
		noun: 'cancellation of the contract',
		confirmSubject: 'Confirm the cancellation of your contract',
		confirmAction: 'Cancel now',
		acknowledgedSubject: 'We received your cancellation',
	},
} as const satisfies Record<
	ContractTerminationKind,
	{
		noun: string;
		confirmSubject: string;
		confirmAction: string;
		acknowledgedSubject: string;
	}
>;

export const CONTRACT_TERMINATION_EMAIL = {
	CONFIRM_NOTICE_KEY: 'contract-termination-confirm',
	ACKNOWLEDGED_NOTICE_KEY: 'contract-termination-acknowledged',
	CONFIRM_NOTE:
		'If you did not ask for this, ignore this email. Nothing changes until the link is used.',
	ACKNOWLEDGED_NOTE:
		'Usage up to now stays payable. The rest of your balance is yours: withdraw it in the dashboard under Billing.',
	WITHDRAWAL_PERIOD_PASSED:
		'The withdrawal period has passed, so we handle your request as a cancellation. It has the same effect.',
} as const;

export const CONTRACT_TERMINATION_VERIFICATION_FAILED_MESSAGE =
	'The human verification check failed. Reload the page and try again.';

export const CONTRACT_TERMINATION_LINK_INVALID_MESSAGE =
	'This confirmation link is invalid or has expired. Start again on the cancellation page.';
