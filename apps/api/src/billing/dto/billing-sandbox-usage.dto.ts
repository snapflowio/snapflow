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
import {
	pageLimit,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPageFields } from '../../common/dto/cursor-page.dto';
import {
	BILLING_USAGE_QUERY,
	BillingEvidenceStatus,
	SandboxBillingState,
} from '../constants/billing.constants';
import { SandboxUsageSort } from '../queries/sandbox-usage.query';
import { serviceWindowShape } from './billing-line-item.dto';

const billingEvidenceCountsSchema = contract(
	'BillingEvidenceCountsDto',
	z.object({
		[BillingEvidenceStatus.PENDING]: z.int(),
		[BillingEvidenceStatus.CORROBORATED]: z.int(),
	})
);

export const billingSandboxUsageSchema = contract(
	'BillingSandboxUsageDto',
	z.object({
		sandboxId: z.string(),
		sandboxName: z
			.string()
			.optional()
			.meta({ description: 'Omitted once the sandbox has been deleted.' }),
		totalMicroUsd: z.string(),
		lineCount: z.int(),
		firstServiceStart: z.iso.datetime(),
		lastServiceThrough: z.iso.datetime(),
		evidence: billingEvidenceCountsSchema,
	})
);

export type BillingSandboxUsageDto = z.input<typeof billingSandboxUsageSchema>;

export const billingSandboxUsagePageSchema = contract(
	'BillingSandboxUsagePageDto',
	cursorPageFields(billingSandboxUsageSchema).extend({
		totalMicroUsd: z.string().meta({
			description: 'Effective usage of every sandbox matching the filter',
		}),
	})
);

export type BillingSandboxUsagePageDto = z.input<
	typeof billingSandboxUsagePageSchema
>;

export const listBillingSandboxUsageQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	limit: pageLimit(BILLING_USAGE_QUERY),
	search: searchQuery('Case-insensitive part of the sandbox name or ID'),
	sort: z.enum(SandboxUsageSort).default(SandboxUsageSort.LAST_ACTIVITY),
	direction: sortDirectionSchema.default(SortDirection.DESC),
	...serviceWindowShape,
});

export type ListBillingSandboxUsageQueryDto = z.output<
	typeof listBillingSandboxUsageQuerySchema
>;

export const sandboxBillingSummarySchema = contract(
	'SandboxBillingSummaryDto',
	z.object({
		state: z.enum(SandboxBillingState),
		placementId: z.uuid().optional(),
		assignmentGeneration: z.int().optional(),
		estimatedHourlyMicroUsd: z.string().optional(),
		liveAccrualMicroUsd: z.string().optional(),
	})
);

export type SandboxBillingSummaryDto = z.input<
	typeof sandboxBillingSummarySchema
>;
