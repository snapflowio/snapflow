/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MACHINE_UNPOSTED_PATTERN = /^[1-9][0-9]{0,12}$/;

export const MACHINE_HOST_SETTINGS_WAKE_TOPIC = 'machine-host-settings';

export const MachineHostSettingsErrorCode = {
	UNPOSTED_TOO_LARGE: 'machine_max_unposted_too_large',
	CUSTOMERS_ON_MACHINE: 'customers_on_machine',
} as const;

export const SANDBOX_BANDWIDTH_LIMIT_MBPS = {
	MINIMUM: 1,
	MAXIMUM: 32_000,
} as const;

export const SANDBOX_BURST_MIB = { MINIMUM: 0, MAXIMUM: 1_024 } as const;

export const SANDBOX_PACKETS_PER_SECOND = {
	MINIMUM: 1_000,
	MAXIMUM: 1_000_000,
} as const;

export const SANDBOX_NEW_CONNECTIONS_PER_SECOND = {
	MINIMUM: 1,
	MAXIMUM: 10_000,
} as const;

export const SANDBOX_MAX_CONNECTIONS = {
	MINIMUM: 64,
	MAXIMUM: 262_144,
} as const;

export const SANDBOX_TRAFFIC_POLICY = {
	UPLOAD_BANDWIDTH_LIMIT_MBPS: 20,
	DOWNLOAD_BANDWIDTH_LIMIT_MBPS: 100,
	BURST_MIB: 128,
	PACKETS_PER_SECOND: 25_000,
	NEW_CONNECTIONS_PER_SECOND: 50,
	MAX_CONNECTIONS: 4_096,
	MACHINE_LINK_SHARE_BASIS_POINTS: 6_000,
} as const;

export const RENT_GPU_ONLY_WHEN_IDLE_DESCRIPTION =
	'Rent a GPU that draws the screen only while nobody uses the computer. When someone returns, its work is stopped like other interruptible work';
