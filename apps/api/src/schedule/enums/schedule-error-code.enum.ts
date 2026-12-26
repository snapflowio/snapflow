/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum ScheduleErrorCode {
	NOT_FOUND = 'schedule_not_found',
	ORGANIZATION_SUSPENDED = 'schedule_organization_suspended',
	LIMIT_REACHED = 'schedule_limit_reached',
	SERVICE_UNSUPPORTED = 'schedule_service_unsupported',
	SERVICE_NAME_REQUIRED = 'schedule_service_name_required',
	SERVICE_NAME_UNSUPPORTED = 'schedule_service_name_unsupported',
}
