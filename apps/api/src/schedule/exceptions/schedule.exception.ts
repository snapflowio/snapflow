/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ForbiddenException,
	NotFoundException,
} from '@nestjs/common';
import { SCHEDULE_LIMITS } from '@snapflow/schemas/schedule/constants/schedule.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { ScheduleErrorCode } from '../enums/schedule-error-code.enum';

export const SCHEDULE_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(ScheduleErrorCode.NOT_FOUND, 'Schedule not found')
		),
	organizationSuspended: () =>
		new ForbiddenException(
			apiError(
				ScheduleErrorCode.ORGANIZATION_SUSPENDED,
				'The organization is suspended, so its schedules do not run.'
			)
		),
	limitReached: () =>
		new BadRequestException(
			apiError(
				ScheduleErrorCode.LIMIT_REACHED,
				`A service can have at most ${SCHEDULE_LIMITS.MAXIMUM_PER_SERVICE} schedules. Delete a schedule you no longer use, then try again.`
			)
		),
	serviceUnsupported: () =>
		new BadRequestException(
			apiError(
				ScheduleErrorCode.SERVICE_UNSUPPORTED,
				'Databases cannot have schedules. Add the schedule to an application or a compose service.'
			)
		),
	serviceNameRequired: () =>
		new BadRequestException(
			apiError(
				ScheduleErrorCode.SERVICE_NAME_REQUIRED,
				'Choose the compose service whose container runs the command.'
			)
		),
	serviceNameUnsupported: () =>
		new BadRequestException(
			apiError(
				ScheduleErrorCode.SERVICE_NAME_UNSUPPORTED,
				'Applications have one container, so they take no service name. Remove it, then try again.'
			)
		),
} as const;
