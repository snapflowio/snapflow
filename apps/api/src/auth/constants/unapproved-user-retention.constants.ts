/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const UNAPPROVED_USER_RETENTION = {
	JOB: 'delete-unapproved-accounts',
	BATCH_SIZE: 50,
	LOCK_TTL_SECONDS: 900,
	PENDING_REMINDER_LEAD_DAYS: 30,
} as const;
