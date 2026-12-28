/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const RETENTION_POLICY = {
	idempotencyRecordHours: 24,
	idempotencyPruneBatchSize: 500,
	billingEvidenceDays: 90,
	buildCacheIdleDays: 7,
	rolloutImageHours: 24,
} as const;
