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
	queryArray,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { TIER_REASON_MAXIMUM_LENGTH } from '@snapflow/schemas/machine/constants/machine-review.constants';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { requiredText } from '../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { Machine } from '../../machine/entities/machine.entity';
import { machineUtilizationSchema } from '../../marketplace/dto/host-machine.dto';
import { machineCategorySchema } from '../../marketplace/enums/machine-category.enum';
import { machineTierSchema } from '../../marketplace/enums/machine-tier.enum';
import type { MachineUtilization } from '../../marketplace/queries/machine-utilization.query';
import { adminListingFlagSchema } from '../enums/admin-listing-flag.enum';
import {
	AdminListingSortField,
	adminListingSortFieldSchema,
} from '../enums/admin-listing-sort-field.enum';

export const adminListingSchema = contract(
	'AdminListing',
	z.object({
		machineId: z.uuid(),
		organizationId: z.uuid(),
		tier: machineTierSchema,
		tierReasons: z.array(z.string()),
		adminTierCap: machineTierSchema.nullable(),
		adminTierCapReason: z.string().nullable(),
		datacenterApprovedAt: nullableTimestamp,
		category: machineCategorySchema.nullable(),
		fingerprintConflict: z.boolean(),
		restrictedAt: nullableTimestamp,
		restrictionReason: z.string().nullable(),
		measuredAt: nullableTimestamp,
		utilization: machineUtilizationSchema,
	})
);

export type AdminListingDto = z.input<typeof adminListingSchema>;

export function toAdminListingDto(
	machine: Machine,
	utilization: MachineUtilization
): AdminListingDto {
	return {
		machineId: machine.id,
		organizationId: machine.organizationId,
		tier: machine.tier,
		tierReasons: machine.tierReasons,
		adminTierCap: machine.adminTierCap,
		adminTierCapReason: machine.adminTierCapReason,
		datacenterApprovedAt: toIsoStringOrNull(machine.datacenterApprovedAt),
		category: machine.category,
		fingerprintConflict: machine.fingerprintConflict,
		restrictedAt: toIsoStringOrNull(machine.restrictedAt),
		restrictionReason: machine.restrictionReason,
		measuredAt: toIsoStringOrNull(machine.measuredAt),
		utilization,
	};
}

export const adminListingPageSchema = cursorPage(
	'AdminListingPage',
	adminListingSchema
);

export type AdminListingPageDto = z.input<typeof adminListingPageSchema>;

export const listAdminListingsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	query: searchQuery('Machine or organization ID fragment'),
	tiers: queryArray(machineTierSchema).meta({
		description: 'Tiers to include',
	}),
	flags: queryArray(adminListingFlagSchema).meta({
		description: 'Include listings raising any of these flags',
	}),
	sort: adminListingSortFieldSchema
		.default(AdminListingSortField.TIER)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.DESC)
		.meta({ description: 'Direction to sort by' }),
});

export type ListAdminListingsQueryDto = z.output<
	typeof listAdminListingsQuerySchema
>;

export const updateAdminMachineTierSchema = contract(
	'UpdateAdminMachineTier',
	z.strictObject({
		tierCap: machineTierSchema.nullable().optional().meta({
			description: 'Highest tier the machine may hold; null removes the cap',
		}),
		datacenterApproved: z.boolean().optional(),
		reason: requiredText(TIER_REASON_MAXIMUM_LENGTH),
	})
);

export type UpdateAdminMachineTierDto = z.output<
	typeof updateAdminMachineTierSchema
>;
