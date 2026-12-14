/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SettingsSnapshot } from '../types/settings.types';

export const SETTING_DESCRIPTIONS = {
	maxCpuPerSandbox: 'vCPUs per sandbox',
	maxMemoryPerSandbox: 'GiB of memory per sandbox',
	maxDiskPerSandbox: 'GiB of disk per sandbox',
	listingMinimumDownlinkMbps: 'Minimum downlink to list a machine, Mbps',
	listingMinimumUplinkMbps: 'Minimum uplink to list a machine, Mbps',
	listingMinimumDiskRandomReadIops:
		'Minimum 4 KiB random read IOPS to list a machine',
	listingMinimumDiskSequentialMibps:
		'Minimum sequential disk throughput to list a machine, MiB/s',
	hostPayoutMinimumCents:
		'Net earnings, in cents, after the relay fee, from which a machine is paid out; smaller amounts carry over and Snapflow claims them before any deadline',
	minimumDepositCents: 'Smallest escrow deposit a customer makes, cents',
	storageMicroUsdPerGibMonth:
		'Snapflow storage rate per GiB-month of compressed stored bytes, micro-USD',
	storageCapGibDefault:
		'Stored GiB an organization may keep in Snapflow storage unless an administrator set its own cap',
	minimumMachineReleaseVersion: 'Oldest Snapflow release machines may run',
} as const satisfies Partial<Record<keyof SettingsSnapshot, string>>;
