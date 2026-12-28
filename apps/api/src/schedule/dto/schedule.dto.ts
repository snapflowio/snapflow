/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DEFAULT_TIME_ZONE } from '@snapflow/schemas/common/constants/cron.constants';
import {
	cronExpressionField,
	timeZoneField,
} from '@snapflow/schemas/common/fields/cron.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { logContainerName } from '@snapflow/schemas/log/schemas/log-query.schema';
import { DEFAULT_SCHEDULE_TIMEOUT_SECONDS } from '@snapflow/schemas/schedule/constants/schedule.constants';
import {
	DEFAULT_SCHEDULE_SHELL,
	scheduleShellSchema,
} from '@snapflow/schemas/schedule/enums/schedule-shell.enum';
import {
	scheduleCommandField,
	scheduleDescriptionField,
	scheduleNameField,
	scheduleTimeoutField,
} from '@snapflow/schemas/schedule/schemas/schedule-fields.schema';
import * as z from 'zod';
import { flag } from '../../common/dto/fields/boolean.field';
import {
	nullableTimestamp,
	TIMESTAMP_EXAMPLE,
} from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { Schedule } from '../entities/schedule.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const serviceName = logContainerName.meta({
	description:
		'Compose service whose container runs the command; applications run it in their only container',
	example: 'web',
});

const enabled = flag('Run the command whenever the cron expression is due');

export const scheduleSchema = contract(
	'Schedule',
	z.object({
		id: z.uuid(),
		serviceId: z.uuid(),
		name: z.string().meta({ example: 'Clean up sessions' }),
		description: z.string(),
		cronExpression: z.string().meta({ example: '0 3 * * *' }),
		timezone: z.string().meta({ example: 'Europe/Berlin' }),
		shell: scheduleShellSchema,
		command: z.string(),
		serviceName: z.string().nullable(),
		timeoutSeconds: z.int(),
		enabled,
		nextRunAt: nullableTimestamp.meta({
			description: 'Next time the command runs; null while it is turned off',
		}),
		consecutiveFailures: z.int().meta({
			description: 'Failed runs since the last successful one',
		}),
		disabledReason: z.string().nullable().meta({
			description:
				'Why Snapflow turned the schedule off; null when a person did or it is on',
		}),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type ScheduleDto = z.input<typeof scheduleSchema>;

export function toScheduleDto(schedule: Schedule): ScheduleDto {
	return {
		id: schedule.id,
		serviceId: schedule.serviceId,
		name: schedule.name,
		description: schedule.description,
		cronExpression: schedule.cronExpression,
		timezone: schedule.timezone,
		shell: schedule.shell,
		command: schedule.command,
		serviceName: schedule.serviceName,
		timeoutSeconds: schedule.timeoutSeconds,
		enabled: schedule.enabled,
		nextRunAt: toIsoStringOrNull(schedule.nextRunAt),
		consecutiveFailures: schedule.consecutiveFailures,
		disabledReason: schedule.disabledReason,
		createdAt: schedule.createdAt.toISOString(),
		updatedAt: schedule.updatedAt.toISOString(),
	};
}

export const createScheduleSchema = contract(
	'CreateSchedule',
	z.strictObject({
		name: scheduleNameField,
		description: scheduleDescriptionField.default(''),
		cronExpression: cronExpressionField,
		timezone: timeZoneField.default(DEFAULT_TIME_ZONE),
		shell: scheduleShellSchema.default(DEFAULT_SCHEDULE_SHELL),
		command: scheduleCommandField,
		serviceName: serviceName.optional(),
		timeoutSeconds: scheduleTimeoutField.default(
			DEFAULT_SCHEDULE_TIMEOUT_SECONDS
		),
		enabled: enabled.default(true),
	})
);

export type CreateScheduleDto = z.output<typeof createScheduleSchema>;

export const updateScheduleSchema = contract(
	'UpdateSchedule',
	z
		.strictObject({
			name: scheduleNameField,
			description: scheduleDescriptionField,
			cronExpression: cronExpressionField,
			timezone: timeZoneField,
			shell: scheduleShellSchema,
			command: scheduleCommandField,
			serviceName,
			timeoutSeconds: scheduleTimeoutField,
			enabled,
		})
		.partial()
);

export type UpdateScheduleDto = z.output<typeof updateScheduleSchema>;
