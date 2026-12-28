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
import { flag } from '../../common/dto/fields/boolean.field';
import { integer } from '../../common/dto/fields/number.field';
import { quotaTierSchema } from '../../organization/dto/quota-tier.dto';
import { SETTING_DESCRIPTIONS } from '../constants/setting-descriptions.constants';
import { abuseEnforcementModeSchema } from '../enums/abuse-enforcement-mode.enum';
import { drainingModeSchema } from '../enums/draining-mode.enum';
import { signupModeSchema } from '../enums/signup-mode.enum';
import type { SettingsSnapshot } from '../types/settings.types';

export const settingsSchema = contract(
	'Settings',
	z.object({
		signupMode: signupModeSchema,
		maxCpuPerWorkload: integer(SETTING_DESCRIPTIONS.maxCpuPerWorkload),
		maxMemoryPerWorkload: integer(SETTING_DESCRIPTIONS.maxMemoryPerWorkload),
		maxDiskPerWorkload: integer(SETTING_DESCRIPTIONS.maxDiskPerWorkload),
		minimumMachineReleaseVersion: z
			.string()
			.nullable()
			.meta({
				description: `${SETTING_DESCRIPTIONS.minimumMachineReleaseVersion}; older machines stop taking sandboxes until they update`,
			}),
		listingMinimumDownlinkMbps: integer(
			SETTING_DESCRIPTIONS.listingMinimumDownlinkMbps
		),
		listingMinimumUplinkMbps: integer(
			SETTING_DESCRIPTIONS.listingMinimumUplinkMbps
		),
		listingMinimumDiskRandomReadIops: integer(
			SETTING_DESCRIPTIONS.listingMinimumDiskRandomReadIops
		),
		listingMinimumDiskSequentialMibps: integer(
			SETTING_DESCRIPTIONS.listingMinimumDiskSequentialMibps
		),
		hostPayoutMinimumCents: integer(
			SETTING_DESCRIPTIONS.hostPayoutMinimumCents
		),
		platformFeeBasisPoints: integer(
			SETTING_DESCRIPTIONS.platformFeeBasisPoints
		),
		gpuPlatformFeeBasisPoints: integer(
			SETTING_DESCRIPTIONS.gpuPlatformFeeBasisPoints
		),
		minimumDepositCents: integer(SETTING_DESCRIPTIONS.minimumDepositCents),
		quotaTiers: z.array(quotaTierSchema).meta({
			description:
				'Quota tiers organizations earn from a verified email and confirmed USDC deposits; the highest tier needs deposits in the trailing window',
		}),
		storageMicroUsdPerGibMonth: integer(
			SETTING_DESCRIPTIONS.storageMicroUsdPerGibMonth
		),
		storageCapGibDefault: integer(SETTING_DESCRIPTIONS.storageCapGibDefault),
		abuseEnforcementMode: abuseEnforcementModeSchema,
		maintenanceMode: flag('API requests answer 503 and scheduled jobs stop'),
		drainingMode: drainingModeSchema,
		drainingForce: flag('Drain machines even when sandboxes cannot move'),
		resourceVersion: integer('Send as If-Match when updating the settings'),
		updatedBy: z.uuid().nullable(),
		updatedAt: z.iso.datetime(),
	})
);

export type SettingsDto = z.input<typeof settingsSchema>;

export function toSettingsDto(settings: SettingsSnapshot): SettingsDto {
	return { ...settings, updatedAt: settings.updatedAt.toISOString() };
}
