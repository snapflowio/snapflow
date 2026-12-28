/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DATA_RETENTION = {
	JOB: 'prune-expired-records',
	BATCH_SIZE: 1_000,
	MAXIMUM_BATCHES: 100,
	PUBLISHED_OUTBOX_DAYS: 7,
	FAILED_OUTBOX_DAYS: 30,
	FINISHED_MACHINE_JOB_DAYS: 30,
	FAILED_JOB_PROJECTION_DAYS: 30,
	EXPIRED_SESSION_DAYS: 1,
	ENDED_MACHINE_SESSION_DAYS: 7,
	ENDED_EDGE_SESSION_DAYS: 1,
	LOG_VOLUME_DAYS: 7,
} as const;

const REMOVED_AFTER_RETENTION_TEXT = 'Removed after the retention period';

export const SCRUBBED_PERSONAL_DATA = {
	ORGANIZATION_NAME: 'Deleted organization',
	HOST_DISPLAY_NAME: 'Deleted host',
	ABUSE_REPORT_TEXT: REMOVED_AFTER_RETENTION_TEXT,
	SANCTIONS_APPEAL_TEXT: REMOVED_AFTER_RETENTION_TEXT,
} as const;

export const IP_TRUNCATION = {
	IPV4_FAMILY: 4,
	IPV4_PREFIX_LENGTH: 24,
	IPV6_PREFIX_LENGTH: 48,
} as const;
