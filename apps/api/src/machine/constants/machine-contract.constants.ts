/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const NON_BLANK_PATTERN = /\S/;

export const DATA_KEY_PATTERN = /^[A-Za-z0-9+/]{43}=$/;

export const BYTES_FORMAT = 'byte';

export const MACHINE_CONTRACT_LIMITS = {
	maximumSpeedtestReceipts: 64,
	maximumWorkloadFeatures: 32,
	maximumWorkloadFeatureLength: 64,
} as const;
