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
import { MicroUsd } from '../../common/values/micro-usd.value';
import type { SettingsSnapshot } from '../../settings/types/settings.types';

export const billingConfigSchema = contract(
	'BillingConfig',
	z.object({
		storageMicroUsdPerGibMonth: z.string().meta({
			description:
				'Snapflow storage rate per GiB-month of compressed stored bytes (archives, snapshots, volume backups), micro-USD',
		}),
		minimumDepositMicroUsd: z
			.string()
			.meta({ description: 'Smallest escrow deposit, micro-USD' }),
	})
);

export type BillingConfigDto = z.input<typeof billingConfigSchema>;

export function toBillingConfigDto(
	settings: SettingsSnapshot
): BillingConfigDto {
	return {
		storageMicroUsdPerGibMonth: String(settings.storageMicroUsdPerGibMonth),
		minimumDepositMicroUsd: MicroUsd.fromCents(
			settings.minimumDepositCents
		).toString(),
	};
}
