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
	maxCpuPerWorkload: 'vCPUs per workload',
	maxMemoryPerWorkload: 'GiB of memory per workload',
	maxDiskPerWorkload: 'GiB of disk per workload',
	listingMinimumDownlinkMbps: 'Minimum downlink to list a machine, Mbps',
	listingMinimumUplinkMbps: 'Minimum uplink to list a machine, Mbps',
	listingMinimumDiskRandomReadIops:
		'Minimum 4 KiB random read IOPS to list a machine',
	listingMinimumDiskSequentialMibps:
		'Minimum sequential disk throughput to list a machine, MiB/s',
	hostPayoutMinimumCents:
		'Unlocked host earnings, in cents, from which the daily auto-withdraw pays a host to its pinned payout address; smaller amounts wait for the next run or an on-demand withdrawal',
	platformFeeBasisPoints:
		'Platform fee added to the host supply rate to set the Snapflow price of work without a GPU, in basis points; 4000 is 40%',
	gpuPlatformFeeBasisPoints:
		'Platform fee added to the host supply rate to set the Snapflow price of work with a GPU, in basis points; 2500 is 25%',
	minimumDepositCents: 'Smallest escrow deposit a customer makes, cents',
	storageMicroUsdPerGibMonth:
		'Snapflow storage rate per GiB-month of compressed stored bytes, micro-USD',
	storageCapGibDefault:
		'Stored GiB an organization may keep in Snapflow storage unless an administrator set its own cap',
	minimumMachineReleaseVersion: 'Oldest Snapflow release machines may run',
} as const satisfies Partial<Record<keyof SettingsSnapshot, string>>;
