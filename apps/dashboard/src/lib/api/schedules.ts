/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateSchedule,
	createServiceSchedule,
	deleteSchedule,
	runSchedule,
	type Schedule,
	type UpdateSchedule,
	updateSchedule,
} from '@snapflow/api-client';
import {
	listScheduleDeploymentsOptions,
	listScheduleDeploymentsQueryKey,
	listServiceSchedulesOptions,
	listServiceSchedulesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, type QueryKey } from '@tanstack/svelte-query';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';

export const SCHEDULE_RUN_KEYS: readonly QueryKey[] = [
	operationQueryKey(listServiceSchedulesQueryKey({ path: { serviceId: '' } })),
	operationQueryKey(
		listScheduleDeploymentsQueryKey({ path: { scheduleId: '' } })
	),
];

export function serviceSchedulesQueryOptions(serviceId: string) {
	return listServiceSchedulesOptions({ path: { serviceId } });
}

export function scheduleRunsQueryOptions(scheduleId: string) {
	return listScheduleDeploymentsOptions({ path: { scheduleId } });
}

export function createScheduleMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: CreateSchedule) =>
			(await createServiceSchedule({ path: { serviceId }, body })).data,
		meta: {
			invalidates: SCHEDULE_RUN_KEYS,
			success: 'Schedule created',
			failure: 'Failed to create the schedule',
		},
	});
}

export function updateScheduleMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ id, body }: { id: string; body: UpdateSchedule }) =>
			(await updateSchedule({ path: { scheduleId: id }, body })).data,
		meta: {
			invalidates: SCHEDULE_RUN_KEYS,
			success: 'Schedule updated',
			failure: 'Failed to update the schedule',
		},
	});
}

export function deleteScheduleMutationOptions() {
	return mutationOptions({
		mutationFn: async (schedule: Schedule) => {
			await deleteSchedule({ path: { scheduleId: schedule.id } });
			return schedule;
		},
		meta: {
			invalidates: SCHEDULE_RUN_KEYS,
			success: 'Schedule deleted',
			failure: 'Failed to delete the schedule',
		},
	});
}

export function runScheduleMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ id }: Schedule) =>
			(await runSchedule({ path: { scheduleId: id } })).data,
		meta: {
			invalidates: SCHEDULE_RUN_KEYS,
			success: 'Run started',
			failure: 'Failed to start the run',
		},
	});
}
