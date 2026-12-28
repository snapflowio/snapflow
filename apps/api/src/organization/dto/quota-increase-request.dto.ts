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
import { searchQuery } from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { QUOTA_INCREASE_REQUEST_LIMITS } from '@snapflow/schemas/organization/constants/quota-increase-request.constants';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nonnegativeInt32 } from '../../common/dto/fields/number.field';
import { requiredText } from '../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { OrganizationQuotaIncreaseRequest } from '../entities/organization-quota-increase-request.entity';
import {
	QuotaIncreaseRequestSortField,
	quotaIncreaseRequestSortFieldSchema,
} from '../enums/quota-increase-request-sort-field.enum';
import { quotaIncreaseRequestStatusSchema } from '../enums/quota-increase-request-status.enum';

export const quotaIncreaseRequestSchema = contract(
	'QuotaIncreaseRequest',
	z.object({
		id: z.uuid(),
		organizationId: z.uuid(),
		requestedCpu: z.int().meta({ description: 'vCPUs requested in total' }),
		requestedMemory: z
			.int()
			.meta({ description: 'GiB of memory requested in total' }),
		requestedDisk: z
			.int()
			.meta({ description: 'GiB of disk requested in total' }),
		requestedGpu: z.int().meta({ description: 'GPUs requested in total' }),
		useCase: z.string(),
		status: quotaIncreaseRequestStatusSchema,
		requestedBy: z.uuid().nullable(),
		reviewedBy: z.uuid().nullable(),
		reviewedAt: nullableTimestamp,
		decisionReason: z.string().nullable().meta({
			description: 'Why the request was denied, or the note left on approval',
		}),
		createdAt: z.iso.datetime(),
	})
);

export type QuotaIncreaseRequestDto = z.input<
	typeof quotaIncreaseRequestSchema
>;

export function toQuotaIncreaseRequestDto(
	request: OrganizationQuotaIncreaseRequest
): QuotaIncreaseRequestDto {
	return {
		id: request.id,
		organizationId: request.organizationId,
		requestedCpu: request.requestedCpu,
		requestedMemory: request.requestedMemory,
		requestedDisk: request.requestedDisk,
		requestedGpu: request.requestedGpu,
		useCase: request.useCase,
		status: request.status,
		requestedBy: request.requestedBy,
		reviewedBy: request.reviewedBy,
		reviewedAt: toIsoStringOrNull(request.reviewedAt),
		decisionReason: request.decisionReason,
		createdAt: request.createdAt.toISOString(),
	};
}

const adminQuotaIncreaseRequestSchema = contract(
	'AdminQuotaIncreaseRequest',
	quotaIncreaseRequestSchema.extend({
		organizationName: z.string().nullable(),
		organizationTier: z
			.int()
			.meta({ description: 'Quota tier the organization holds' }),
	})
);

export const adminQuotaIncreaseRequestPageSchema = cursorPage(
	'AdminQuotaIncreaseRequestPage',
	adminQuotaIncreaseRequestSchema
);

export type AdminQuotaIncreaseRequestPageDto = z.input<
	typeof adminQuotaIncreaseRequestPageSchema
>;

export const listQuotaIncreaseRequestsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	status: quotaIncreaseRequestStatusSchema.optional(),
	query: searchQuery(
		'Request ID, organization ID, organization name or use case fragment'
	),
	sort: quotaIncreaseRequestSortFieldSchema
		.default(QuotaIncreaseRequestSortField.CREATED_AT)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.DESC)
		.meta({ description: 'Direction to sort by' }),
});

export type ListQuotaIncreaseRequestsQueryDto = z.output<
	typeof listQuotaIncreaseRequestsQuerySchema
>;

export const createQuotaIncreaseRequestSchema = contract(
	'CreateQuotaIncreaseRequest',
	z.strictObject({
		requestedCpu: nonnegativeInt32.meta({
			description: 'vCPUs the organization needs in total',
		}),
		requestedMemory: nonnegativeInt32.meta({
			description: 'GiB of memory the organization needs in total',
		}),
		requestedDisk: nonnegativeInt32.meta({
			description: 'GiB of disk the organization needs in total',
		}),
		requestedGpu: nonnegativeInt32.meta({
			description: 'GPUs the organization needs in total',
		}),
		useCase: z
			.string()
			.trim()
			.min(QUOTA_INCREASE_REQUEST_LIMITS.useCaseMinimumLength)
			.max(QUOTA_INCREASE_REQUEST_LIMITS.useCaseMaximumLength)
			.meta({
				description: 'What the organization runs and why it needs more',
			}),
	})
);

export type CreateQuotaIncreaseRequestDto = z.output<
	typeof createQuotaIncreaseRequestSchema
>;

export const approveQuotaIncreaseRequestSchema = contract(
	'ApproveQuotaIncreaseRequest',
	z.strictObject({
		note: z
			.string()
			.max(QUOTA_INCREASE_REQUEST_LIMITS.decisionReasonMaximumLength)
			.optional()
			.meta({ description: 'Note recorded with the approval' }),
	})
);

export type ApproveQuotaIncreaseRequestDto = z.output<
	typeof approveQuotaIncreaseRequestSchema
>;

export const denyQuotaIncreaseRequestSchema = contract(
	'DenyQuotaIncreaseRequest',
	z.strictObject({
		reason: requiredText(
			QUOTA_INCREASE_REQUEST_LIMITS.decisionReasonMaximumLength,
			'Why the request is denied; emailed to the requester'
		),
	})
);

export type DenyQuotaIncreaseRequestDto = z.output<
	typeof denyQuotaIncreaseRequestSchema
>;
