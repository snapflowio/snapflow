/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { semver } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { quantity } from '../../common/dto/fields/number.field';
import { QUOTA_TIERS_MAXIMUM } from '../../organization/constants/organization-quota-tier.constants';
import { quotaTierSchema } from '../../organization/dto/quota-tier.dto';
import { SETTING_DESCRIPTIONS } from '../constants/setting-descriptions.constants';
import { SETTINGS_POSITIVE_MINIMUM } from '../constants/settings.constants';
import { abuseEnforcementModeSchema } from '../enums/abuse-enforcement-mode.enum';
import { drainingModeSchema } from '../enums/draining-mode.enum';
import { signupModeSchema } from '../enums/signup-mode.enum';

function positiveQuantity(description: string) {
	return z.int().min(SETTINGS_POSITIVE_MINIMUM).meta({ description });
}

export const updateSettingsSchema = contract(
	'UpdateSettings',
	z
		.strictObject({
			signupMode: signupModeSchema,
			maxCpuPerSandbox: quantity(SETTING_DESCRIPTIONS.maxCpuPerSandbox),
			maxMemoryPerSandbox: quantity(SETTING_DESCRIPTIONS.maxMemoryPerSandbox),
			maxDiskPerSandbox: quantity(SETTING_DESCRIPTIONS.maxDiskPerSandbox),
			minimumMachineReleaseVersion: semver.nullable().meta({
				description: SETTING_DESCRIPTIONS.minimumMachineReleaseVersion,
			}),
			listingMinimumDownlinkMbps: quantity(
				SETTING_DESCRIPTIONS.listingMinimumDownlinkMbps
			),
			listingMinimumUplinkMbps: quantity(
				SETTING_DESCRIPTIONS.listingMinimumUplinkMbps
			),
			listingMinimumDiskRandomReadIops: quantity(
				SETTING_DESCRIPTIONS.listingMinimumDiskRandomReadIops
			),
			listingMinimumDiskSequentialMibps: quantity(
				SETTING_DESCRIPTIONS.listingMinimumDiskSequentialMibps
			),
			hostPayoutMinimumCents: quantity(
				SETTING_DESCRIPTIONS.hostPayoutMinimumCents
			),
			minimumDepositCents: quantity(SETTING_DESCRIPTIONS.minimumDepositCents),
			quotaTiers: z
				.array(quotaTierSchema)
				.nonempty()
				.max(QUOTA_TIERS_MAXIMUM)
				.meta({
					description:
						'Quota tiers numbered from 1 without gaps; existing organizations are re-evaluated on the next sweep',
				}),
			storageMicroUsdPerGibMonth: quantity(
				SETTING_DESCRIPTIONS.storageMicroUsdPerGibMonth
			),
			storageCapGibDefault: positiveQuantity(
				SETTING_DESCRIPTIONS.storageCapGibDefault
			),
			abuseEnforcementMode: abuseEnforcementModeSchema,
		})
		.partial()
);

export type UpdateSettingsDto = z.output<typeof updateSettingsSchema>;

export const setMaintenanceModeSchema = contract(
	'SetMaintenanceMode',
	z.strictObject({
		enabled: z
			.boolean()
			.meta({ description: 'Answer non-admin requests with 503' }),
	})
);

export type SetMaintenanceModeDto = z.output<typeof setMaintenanceModeSchema>;

export const setDrainingPolicySchema = contract(
	'SetDrainingPolicy',
	z.strictObject({
		mode: drainingModeSchema,
		force: z
			.boolean()
			.meta({ description: 'Stop running sandboxes so drains converge' }),
	})
);

export type SetDrainingPolicyDto = z.output<typeof setDrainingPolicySchema>;
