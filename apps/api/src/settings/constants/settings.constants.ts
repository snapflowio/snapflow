/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import {
	GPU_PLATFORM_FEE_BASIS_POINTS,
	PLATFORM_FEE_BASIS_POINTS,
} from '@snapflow/schemas/marketplace/constants/pricing.constants';
import { DEFAULT_QUOTA_TIERS } from '../../organization/constants/organization-quota-tier.constants';
import { AbuseEnforcementMode } from '../enums/abuse-enforcement-mode.enum';
import { DrainingMode } from '../enums/draining-mode.enum';
import { SignupMode } from '../enums/signup-mode.enum';

export const SETTINGS_ID = 1;
export const SETTINGS_RESOURCE_VERSION_INITIAL = 1;

export const SETTINGS_WAKE = {
	topic: 'settings',
	id: 'current',
} as const;

export const SETTINGS_CACHE_MAX_AGE_MILLISECONDS = MILLISECONDS_PER_MINUTE;

export const MAINTENANCE_RECONCILE_JOB = 'reconcile-maintenance-mode';

export const SettingsEvents = {
	CHANGED: 'settings.changed',
} as const;

export const SETTINGS_PROBLEM_CODE = {
	VERSION_CONFLICT: 'SETTINGS_VERSION_CONFLICT',
	NOT_CONFIGURED: 'SETTING_NOT_CONFIGURED',
	INVALID: 'SETTINGS_INVALID',
	MAINTENANCE: 'MAINTENANCE_MODE',
} as const;

export const SETTINGS_POSITIVE_MINIMUM = 1;

export const SETTINGS_FIRST_RUN_ACTOR_ID = 'settings-first-run';

export const SETTINGS_DEFAULTS = {
	signupMode: SignupMode.WAITLIST,
	maxCpuPerWorkload: 4,
	maxMemoryPerWorkload: 8,
	maxDiskPerWorkload: 10,
	minimumMachineReleaseVersion: null,
	listingMinimumDownlinkMbps: 200,
	listingMinimumUplinkMbps: 100,
	listingMinimumDiskRandomReadIops: 20_000,
	listingMinimumDiskSequentialMibps: 500,
	hostPayoutMinimumCents: 1_000,
	platformFeeBasisPoints: PLATFORM_FEE_BASIS_POINTS,
	gpuPlatformFeeBasisPoints: GPU_PLATFORM_FEE_BASIS_POINTS,
	minimumDepositCents: 500,
	quotaTiers: DEFAULT_QUOTA_TIERS.map((tier) => structuredClone(tier)),
	storageMicroUsdPerGibMonth: 45_000,
	storageCapGibDefault: 1_000,
	abuseEnforcementMode: AbuseEnforcementMode.ENFORCE,
	maintenanceMode: false,
	drainingMode: DrainingMode.ARCHIVE,
	drainingForce: false,
} as const;
