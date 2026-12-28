/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { liveOrganizationResourceSchema } from '../../organization/constants/live-organization-resource.constants';
import { heldFundSchema } from '../../settlement/constants/held-funds.constants';
import { evmAddress } from '../../settlement/dto/fields/evm.field';
import { accountDeletionPlanSchema } from '../enums/account-deletion-plan.enum';

const organizationDeletionBlockersFields = z.object({
	liveResources: z.array(liveOrganizationResourceSchema).meta({
		description: 'Resource kinds that must be deleted first',
	}),
	heldFunds: z
		.array(heldFundSchema)
		.meta({ description: 'Funds that must be withdrawn first' }),
});

export const organizationDeletionBlockersSchema = contract(
	'OrganizationDeletionBlockers',
	organizationDeletionBlockersFields
);

export type OrganizationDeletionBlockersDto = z.input<
	typeof organizationDeletionBlockersSchema
>;

export const scheduledAccountDeletionSchema = contract(
	'ScheduledAccountDeletion',
	z.object({
		scheduledAt: z.iso.datetime().meta({
			description:
				'When the account owner asked to withdraw everything and delete',
		}),
		expiresAt: z.iso.datetime().meta({
			description:
				'When the request expires if the funds are not withdrawn by then; nothing is deleted and it has to be scheduled again',
		}),
		destinationAddress: evmAddress.meta({
			description: 'Wallet the remaining USDC is withdrawn to',
		}),
	})
);

export type ScheduledAccountDeletionDto = z.input<
	typeof scheduledAccountDeletionSchema
>;

export const accountDeletionBlockersSchema = contract(
	'AccountDeletionBlockers',
	organizationDeletionBlockersFields.extend({
		sharedOrganizations: z.array(z.string()).meta({
			description:
				'Shared organizations the account solely owns; transfer or delete them first',
		}),
		plan: accountDeletionPlanSchema.meta({
			description:
				'ready deletes now; forfeit deletes once the owner gives up customerFundsMicroUsd; withdraw schedules the deletion until the funds are withdrawn; blocked waits for the other blockers',
		}),
		customerFundsMicroUsd: decimalString.meta({
			description:
				'Escrow balance, pending withdrawal and team wallet USDC still in the organizations the account solely owns',
		}),
		forfeitMaxMicroUsd: decimalString.meta({
			description: 'Most customer funds the owner may give up to delete now',
		}),
		forfeitableCreditMicroUsd: decimalString.meta({
			description:
				'Goodwill billing credit that is given up when the account is deleted',
		}),
		scheduledDeletion: scheduledAccountDeletionSchema.nullable().meta({
			description: 'The pending withdraw-and-delete request, if any',
		}),
		resourcesDeletedAt: z.iso.datetime().nullable().meta({
			description:
				'When Snapflow deletes the remaining resources by itself because the contract has ended',
		}),
	})
);

export type AccountDeletionBlockersDto = z.input<
	typeof accountDeletionBlockersSchema
>;

export const scheduleAccountDeletionSchema = contract(
	'ScheduleAccountDeletion',
	z.object({
		destinationAddress: evmAddress.meta({
			description: 'Wallet to withdraw the remaining USDC to',
		}),
	})
);

export type ScheduleAccountDeletionDto = z.output<
	typeof scheduleAccountDeletionSchema
>;

export const forfeitAccountDeletionSchema = contract(
	'ForfeitAccountDeletion',
	z.object({
		forfeitMicroUsd: decimalString.meta({
			description:
				'The exact customer funds the owner gives up, as listed in the deletion blockers',
		}),
	})
);

export type ForfeitAccountDeletionDto = z.output<
	typeof forfeitAccountDeletionSchema
>;
