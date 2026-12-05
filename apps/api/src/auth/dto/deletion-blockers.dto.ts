/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { liveOrganizationResourceSchema } from '../../organization/constants/live-organization-resource.constants';
import { heldFundSchema } from '../../settlement/constants/held-funds.constants';

const organizationDeletionBlockersFields = z.object({
	liveResources: z.array(liveOrganizationResourceSchema).meta({
		description: 'Resource kinds that must be deleted first',
	}),
	heldFunds: z
		.array(heldFundSchema)
		.meta({ description: 'Funds that must be withdrawn first' }),
});

export const organizationDeletionBlockersSchema = contract(
	'OrganizationDeletionBlockersDto',
	organizationDeletionBlockersFields
);

export type OrganizationDeletionBlockersDto = z.input<
	typeof organizationDeletionBlockersSchema
>;

export const accountDeletionBlockersSchema = contract(
	'AccountDeletionBlockersDto',
	organizationDeletionBlockersFields.extend({
		sharedOrganizations: z.array(z.string()).meta({
			description:
				'Shared organizations the account solely owns; transfer or delete them first',
		}),
	})
);

export type AccountDeletionBlockersDto = z.input<
	typeof accountDeletionBlockersSchema
>;
