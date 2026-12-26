/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import { pageLimit } from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	BILLING_USAGE_QUERY,
	BillingEvidenceStatus,
	BillingExportFormat,
	BillingLineCategory,
} from '../constants/billing.constants';
import { billingLineQuantitiesSchema } from '../schemas/billing-line-quantities.schema';
import { billingResourceSchema } from './billing-resource.dto';

export const serviceWindowShape = {
	from: dateTimeCodec.optional().meta({
		description: 'Includes lines whose service ends at or after this instant',
	}),
	to: dateTimeCodec.optional().meta({
		description: 'Includes lines whose service ends before this instant',
	}),
};

export const billingLineItemSchema = contract(
	'BillingLineItem',
	z.object({
		id: z.string(),
		customerOrganizationId: z.uuid(),
		resource: billingResourceSchema.meta({
			description: 'The service, sandbox or volume the line charges for',
		}),
		placementId: z.string().nullable().meta({
			description: 'Placement of the workload; null for a volume',
		}),
		machineId: z.string(),
		hostOrganizationId: z.string().optional(),
		resourceSku: z.string(),
		category: z.enum(BillingLineCategory).meta({
			description:
				'compute: the service or sandbox ran; storage: a volume, or the disk of a stopped service or sandbox',
		}),
		periodStart: z.iso.datetime(),
		periodEnd: z.iso.datetime(),
		amountMicroUsd: z.string(),
		adjustmentMicroUsd: z.string(),
		effectiveMicroUsd: z.string(),
		consumedQuantities: z.record(z.string(), z.string()),
		placementPriceId: z.uuid().optional(),
		quantities: billingLineQuantitiesSchema.optional().meta({
			description: 'Priced resource-milliseconds',
		}),
		evidenceStatus: z.enum(BillingEvidenceStatus),
		contentDigest: z.string(),
		reconciliationReason: z.string().optional(),
		reconciledAt: z.iso.datetime().optional(),
		sourceType: z.string(),
		sourceId: z.string(),
	})
);

export type BillingLineItemDto = z.input<typeof billingLineItemSchema>;

export const billingLineItemPageSchema = cursorPage(
	'BillingLineItemPage',
	billingLineItemSchema
);

export type BillingLineItemPageDto = z.input<typeof billingLineItemPageSchema>;

export const listBillingUsageQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	limit: pageLimit(BILLING_USAGE_QUERY),
	sandboxId: z.uuid().optional(),
	...serviceWindowShape,
});

export type ListBillingUsageQueryDto = z.output<
	typeof listBillingUsageQuerySchema
>;

export const exportBillingQuerySchema = z.strictObject({
	format: z.enum(BillingExportFormat).default(BillingExportFormat.CSV),
	...serviceWindowShape,
});

export type ExportBillingQueryDto = z.output<typeof exportBillingQuerySchema>;
