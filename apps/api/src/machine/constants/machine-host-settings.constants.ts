/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MACHINE_UNCLAIMED_FLOAT_PATTERN = /^[1-9][0-9]{0,12}$/;

export const MACHINE_HOST_SETTINGS_SCHEMA_VERSION = 2;

export const MACHINE_HOST_SETTINGS_WAKE_TOPIC = 'machine-host-settings';

export const MachineHostSettingsErrorCode = {
	FLOAT_TOO_LARGE: 'machine_unclaimed_float_too_large',
} as const;
