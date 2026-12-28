/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const ContractTerminationKind = {
	WITHDRAWAL: 'withdrawal',
	CANCELLATION: 'cancellation',
} as const;

export type ContractTerminationKind =
	(typeof ContractTerminationKind)[keyof typeof ContractTerminationKind];

export const contractTerminationKindSchema = contract(
	'ContractTerminationKind',
	z.enum(ContractTerminationKind).meta({
		description:
			'withdrawal: withdraw from the contract within the withdrawal period, which consumers have by law; cancellation: end the contract at any time',
	})
);
