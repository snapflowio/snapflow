/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const REPORTED_GPU_CARD_LIMITS = Object.freeze({
	COUNT: 16,
	ID_LENGTH: 256,
	NAME_LENGTH: 128,
	REASON_LENGTH: 500,
});

export const GpuCardErrorCode = {
	NOT_FOUND: 'gpu_card_not_found',
	NOT_INTERRUPTIBLE: 'gpu_card_not_interruptible',
	BUSY: 'gpu_card_busy',
} as const;
