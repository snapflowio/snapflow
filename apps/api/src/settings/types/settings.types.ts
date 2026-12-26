/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Settings } from '../entities/settings.entity';

export type SettingsSnapshot = Readonly<Omit<Settings, 'id'>>;

type Metadata = 'resourceVersion' | 'updatedAt' | 'updatedBy';

type SettingsValues = Omit<SettingsSnapshot, Metadata>;

export type SettingsChanges = Partial<SettingsValues>;

export function toSettingsSnapshot(settings: Settings): SettingsSnapshot {
	return Object.freeze({
		signupMode: settings.signupMode,
		maxCpuPerWorkload: settings.maxCpuPerWorkload,
		maxMemoryPerWorkload: settings.maxMemoryPerWorkload,
		maxDiskPerWorkload: settings.maxDiskPerWorkload,
		minimumMachineReleaseVersion: settings.minimumMachineReleaseVersion,
		listingMinimumDownlinkMbps: settings.listingMinimumDownlinkMbps,
		listingMinimumUplinkMbps: settings.listingMinimumUplinkMbps,
		listingMinimumDiskRandomReadIops: settings.listingMinimumDiskRandomReadIops,
		listingMinimumDiskSequentialMibps:
			settings.listingMinimumDiskSequentialMibps,
		hostPayoutMinimumCents: settings.hostPayoutMinimumCents,
		platformFeeBasisPoints: settings.platformFeeBasisPoints,
		gpuPlatformFeeBasisPoints: settings.gpuPlatformFeeBasisPoints,
		minimumDepositCents: settings.minimumDepositCents,
		quotaTiers: structuredClone(settings.quotaTiers),
		storageMicroUsdPerGibMonth: settings.storageMicroUsdPerGibMonth,
		storageCapGibDefault: settings.storageCapGibDefault,
		abuseEnforcementMode: settings.abuseEnforcementMode,
		maintenanceMode: settings.maintenanceMode,
		drainingMode: settings.drainingMode,
		drainingForce: settings.drainingForce,
		resourceVersion: settings.resourceVersion,
		updatedBy: settings.updatedBy,
		updatedAt: settings.updatedAt,
	});
}
