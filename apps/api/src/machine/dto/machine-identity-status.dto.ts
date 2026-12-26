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
import { machinePayoutStateSchema } from '../../settlement/enums/payouts/machine-payout-state.enum';
import {
	PayoutReadiness,
	payoutReadinessSchema,
} from '../../settlement/enums/payouts/payout-readiness.enum';
import { machineFullFields } from './machine-full.dto';

export const machineIdentityStatusSchema = contract(
	'MachineIdentityStatus',
	machineFullFields.extend({
		payouts: payoutReadinessSchema.meta({
			description:
				'Whether the organization that owns the machine has a payout wallet that can receive its earnings',
			example: PayoutReadiness.READY,
		}),
		payoutState: machinePayoutStateSchema.meta({
			description:
				"Where the machine's on-chain payout stands against the organization's payout wallet; unapproved_change means a change to another address is scheduled and the current payout address should cancel it",
		}),
	})
);

export type MachineIdentityStatusDto = z.input<
	typeof machineIdentityStatusSchema
>;
