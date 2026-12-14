/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const OCI_DIGEST_PREFIX = 'sha256:';

export const MACHINE_SNAPSHOT_INVENTORY_LIMITS = {
	maximumSnapshotsPerReport: 192,
	maximumErrorReasonLength: 2_048,
} as const;

export const MACHINE_SNAPSHOT_TARGETS = {
	retentionBatchSize: 500,
} as const;
