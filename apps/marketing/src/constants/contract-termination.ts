/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ContractTerminationKind } from '@snapflow/api-client';
import { WITHDRAWAL_PERIOD_DAYS } from '@snapflow/schemas/billing/constants/customer-type.constants';

export const CONTRACT_TERMINATION_COPY = {
	[ContractTerminationKind.Withdrawal]: {
		start: 'Withdraw from contract',
		confirm: 'Confirm withdrawal',
		title: 'Withdraw from the contract',
		description: `Consumers can withdraw within ${WITHDRAWAL_PERIOD_DAYS} days of signing up. Usage up to the withdrawal stays payable and the rest of your balance is yours. After that, the request counts as a cancellation.`,
		recorded: 'Withdrawal received',
	},
	[ContractTerminationKind.Cancellation]: {
		start: 'Cancel contract',
		confirm: 'Cancel now',
		title: 'Cancel the contract',
		description:
			'You can end the contract at any time. Compute in the organizations where you are the only owner is stopped, usage up to then stays payable, and the rest of your balance is yours.',
		recorded: 'Cancellation received',
	},
} as const satisfies Record<
	ContractTerminationKind,
	{
		start: string;
		confirm: string;
		title: string;
		description: string;
		recorded: string;
	}
>;

export const CONTRACT_TERMINATION_MESSAGE = {
	VERIFICATION_PENDING:
		'Finish the human check above the button, then try again.',
	CONFIG_UNAVAILABLE:
		'This page could not reach Snapflow. Try again shortly or email support.',
	REQUEST_FAILED: 'The request could not be sent. Try again.',
	CONFIRM_FAILED:
		'The contract could not be ended. Try again, or start again below if the link has expired.',
} as const;
