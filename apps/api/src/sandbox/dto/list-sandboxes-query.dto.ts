/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SortDirection,
	sortDirectionSchema,
} from '@snapflow/schemas/common/enums/sort-direction.enum';
import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import {
	queryArray,
	queryBoolean,
	queryInteger,
} from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { MINIMUM_SANDBOX_RESOURCE_FILTER } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import * as z from 'zod';
import { locationCode } from '../../location/dto/fields/location-code.field';
import {
	WorkloadState,
	workloadStateSchema,
} from '../../workload/enums/workload-state.enum';
import {
	SandboxListSortField,
	sandboxListSortFieldSchema,
} from '../enums/sandbox-list-sort-field.enum';

const DESTROYED_STATE_FILTER_MESSAGE = 'Destroyed sandboxes are not listed';
const RANGE_START_EXAMPLE = '2024-01-01T00:00:00Z';
const RANGE_END_EXAMPLE = '2024-12-31T23:59:59Z';

function resourceFilter(description: string) {
	return queryInteger()
		.min(MINIMUM_SANDBOX_RESOURCE_FILTER)
		.optional()
		.meta({ description });
}

function timeFilter(description: string, example: string) {
	return dateTimeCodec.optional().meta({ description, example });
}

export const listSandboxesQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	id: z.string().optional().meta({
		description: 'Filter by ID prefix (case-insensitive)',
	}),
	name: z.string().optional().meta({
		description: 'Filter by name prefix (case-insensitive)',
	}),
	environmentId: z.uuid().optional().meta({
		description: 'Only sandboxes of this environment',
	}),
	projectId: z.uuid().optional().meta({
		description: 'Only sandboxes in the environments of this project',
	}),
	outsideProjects: queryBoolean().meta({
		description: 'Only sandboxes that belong to no project',
	}),
	labels: z.string().optional().meta({
		description: 'JSON encoded labels to filter by',
		example: '{"label1": "value1", "label2": "value2"}',
	}),
	includeErroredDeleted: queryBoolean().meta({
		description: 'Include results with errored state and deleted desired state',
	}),
	states: queryArray(workloadStateSchema)
		.refine((states) => !states?.includes(WorkloadState.DESTROYED), {
			error: DESTROYED_STATE_FILTER_MESSAGE,
		})
		.meta({ description: 'List of states to filter by.' }),
	snapshots: queryArray(z.string()).meta({
		description: 'List of snapshot names to filter by',
	}),
	locations: queryArray(locationCode).meta({
		description:
			'Continents (e.g. europe) or ISO 3166-1 alpha-2 countries (e.g. DE) to filter by',
	}),
	minCpu: resourceFilter('Minimum CPU'),
	maxCpu: resourceFilter('Maximum CPU'),
	minMemoryGiB: resourceFilter('Minimum memory in GiB'),
	maxMemoryGiB: resourceFilter('Maximum memory in GiB'),
	minDiskGiB: resourceFilter('Minimum disk space in GiB'),
	maxDiskGiB: resourceFilter('Maximum disk space in GiB'),
	isRecoverable: z.stringbool().optional().meta({
		description: 'Filter by recoverable status',
	}),
	createdAtAfter: timeFilter(
		'Include items created after this timestamp',
		RANGE_START_EXAMPLE
	),
	createdAtBefore: timeFilter(
		'Include items created before this timestamp',
		RANGE_END_EXAMPLE
	),
	lastEventAfter: timeFilter(
		'Include items with last event after this timestamp',
		RANGE_START_EXAMPLE
	),
	lastEventBefore: timeFilter(
		'Include items with last event before this timestamp',
		RANGE_END_EXAMPLE
	),
	sort: sandboxListSortFieldSchema
		.default(SandboxListSortField.LAST_ACTIVITY_AT)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.DESC)
		.meta({ description: 'Direction to sort by' }),
});

export type ListSandboxesQueryDto = z.output<typeof listSandboxesQuerySchema>;
