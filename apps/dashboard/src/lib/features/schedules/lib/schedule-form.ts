/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Schedule, ScheduleShell } from '@snapflow/api-client';
import { DEFAULT_TIME_ZONE } from '@snapflow/schemas/common/constants/cron.constants';
import {
	cronExpressionField,
	timeZoneField,
} from '@snapflow/schemas/common/fields/cron.field';
import {
	DEFAULT_SCHEDULE_TIMEOUT_SECONDS,
	SCHEDULE_LIMITS,
} from '@snapflow/schemas/schedule/constants/schedule.constants';
import {
	scheduleCommandField,
	scheduleDescriptionField,
	scheduleNameField,
} from '@snapflow/schemas/schedule/schemas/schedule-fields.schema';
import * as z from 'zod';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import {
	composeServiceNameField,
	composeServiceNameValue,
} from '#lib/features/services/lib/forms/compose-service-name.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { wholeNumberText } from '#lib/utils/format.ts';

const TIMEOUT_MESSAGE = `Enter a whole number between ${SCHEDULE_LIMITS.MINIMUM_TIMEOUT_SECONDS} and ${SCHEDULE_LIMITS.MAXIMUM_TIMEOUT_SECONDS}`;

export const SCHEDULE_SHELL_OPTIONS = Object.values(ScheduleShell).map(
	(shell) => ({ value: shell, label: shell })
);

export const scheduleFormSchema = z.object({
	name: scheduleNameField,
	serviceName: composeServiceNameField,
	description: scheduleDescriptionField,
	cronExpression: cronExpressionField,
	timezone: timeZoneField,
	shell: z.enum(ScheduleShell),
	command: scheduleCommandField,
	timeoutSeconds: wholeNumberText({
		minimum: SCHEDULE_LIMITS.MINIMUM_TIMEOUT_SECONDS,
		maximum: SCHEDULE_LIMITS.MAXIMUM_TIMEOUT_SECONDS,
		message: TIMEOUT_MESSAGE,
	}),
	enabled: z.boolean(),
});

export type ScheduleFormValues = z.input<typeof scheduleFormSchema>;

export function scheduleFormValues(
	detail: ServiceDetail,
	schedule: Schedule | null
): ScheduleFormValues {
	return {
		name: schedule?.name ?? '',
		serviceName: composeServiceNameValue(detail, schedule?.serviceName),
		description: schedule?.description ?? '',
		cronExpression: schedule?.cronExpression ?? '',
		timezone: schedule?.timezone ?? DEFAULT_TIME_ZONE,
		shell: schedule?.shell ?? ScheduleShell.Sh,
		command: schedule?.command ?? '',
		timeoutSeconds: String(
			schedule?.timeoutSeconds ?? DEFAULT_SCHEDULE_TIMEOUT_SECONDS
		),
		enabled: schedule?.enabled ?? true,
	};
}

export function scheduleBody(values: ScheduleFormValues) {
	return {
		...values,
		name: values.name.trim(),
		serviceName: values.serviceName ?? undefined,
		description: values.description.trim(),
		cronExpression: values.cronExpression.trim(),
		timeoutSeconds: Number(values.timeoutSeconds),
	};
}

export function deleteScheduleCopy(name: string): ConfirmCopy {
	return {
		title: 'Delete schedule',
		text: [
			'Are you sure you want to delete ',
			{ text: name, bold: true },
			'? ',
			{ text: 'Its run history is deleted too.', error: true },
		],
		confirmLabel: 'Delete schedule',
	};
}
