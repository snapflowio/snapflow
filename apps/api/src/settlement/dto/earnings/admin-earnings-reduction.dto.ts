/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	pageLimit,
	queryArray,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import {
	EARNINGS_REDUCTION_QUERY,
	OFFSETLESS_REDUCTION_REASONS,
} from '../../constants/earnings.constants';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import { earningsReductionReasonSchema } from '../../enums/earnings/earnings-reduction-reason.enum';
import {
	EarningsReductionStatus,
	earningsReductionStatusSchema,
} from '../../enums/earnings/earnings-reduction-status.enum';
import type { AdminEarningsReductionRow } from '../../queries/earnings/admin-earnings-reductions.query';
import type { OwnedHostKey } from '../../queries/host-keys.query';
import { evmAddress } from '../fields/evm.field';

export const adminEarningsReductionSchema = contract(
	'AdminEarningsReduction',
	z.object({
		id: z.uuid(),
		hostOrganizationId: z.uuid(),
		hostOrganizationName: z.string(),
		hostAddress: evmAddress.nullable().meta({
			description:
				'Host key whose locked earnings are reduced; null when nothing was locked and the whole amount is carried over',
		}),
		machineId: z.uuid().nullable(),
		machineName: z.string().nullable(),
		reason: earningsReductionReasonSchema,
		status: earningsReductionStatusSchema,
		requestedMicroUsd: decimalString.meta({
			description:
				'What was asked to be taken back, micro-USD; for a sanctions block only what was locked when it was asked',
		}),
		lockedMicroUsd: decimalString.meta({
			description:
				'Part queued to be taken from locked earnings on chain, micro-USD',
		}),
		reducedMicroUsd: decimalString.nullable().meta({
			description:
				'What the payouts contract really took, micro-USD; null until the reduction has settled on chain',
		}),
		offsetMicroUsd: decimalString.meta({
			description:
				"Part locked earnings could not cover, netted from the host's later postings, micro-USD",
		}),
		sanctionsCaseId: z.uuid().nullable(),
		customerRefundId: z.uuid().nullable().meta({
			description: 'The customer refund that caused the reduction, if any',
		}),
		createdByUserId: z.uuid().nullable(),
		createdByEmail: z.string().nullable(),
		createdAt: z.iso.datetime(),
		settledAt: nullableTimestamp,
	})
);

export type AdminEarningsReductionDto = z.input<
	typeof adminEarningsReductionSchema
>;

function requestedMicroUsd(row: AdminEarningsReductionRow): bigint {
	const offset = BigInt(row.offsetMicroUsd);
	if (row.lockedMicroUsd === null) return offset;
	const locked = BigInt(row.lockedMicroUsd);
	if (OFFSETLESS_REDUCTION_REASONS.has(row.reason)) return locked;
	return (
		offset +
		(row.reducedMicroUsd === null ? locked : BigInt(row.reducedMicroUsd))
	);
}

export function toAdminEarningsReductionDto(
	row: AdminEarningsReductionRow
): AdminEarningsReductionDto {
	const { status } = row;
	return {
		id: row.id,
		hostOrganizationId: row.hostOrganizationId,
		hostOrganizationName: row.hostOrganizationName,
		hostAddress: row.hostAddress,
		machineId: row.machineId,
		machineName: row.machineName,
		reason: row.reason,
		status,
		requestedMicroUsd: requestedMicroUsd(row).toString(),
		lockedMicroUsd: row.lockedMicroUsd ?? ZERO_MICRO_USD,
		reducedMicroUsd:
			status === EarningsReductionStatus.CARRIED_OVER
				? ZERO_MICRO_USD
				: row.reducedMicroUsd,
		offsetMicroUsd: row.offsetMicroUsd,
		sanctionsCaseId: row.sanctionsCaseId,
		customerRefundId: row.customerRefundId,
		createdByUserId: row.createdByUserId,
		createdByEmail: row.createdByEmail,
		createdAt: new Date(row.createdAt).toISOString(),
		settledAt:
			row.settledAt === null ? null : new Date(row.settledAt).toISOString(),
	};
}

export const adminEarningsReductionPageSchema = cursorPage(
	'AdminEarningsReductionPage',
	adminEarningsReductionSchema
);

export type AdminEarningsReductionPageDto = z.input<
	typeof adminEarningsReductionPageSchema
>;

export const listAdminEarningsReductionsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	limit: pageLimit(EARNINGS_REDUCTION_QUERY),
	statuses: queryArray(earningsReductionStatusSchema).meta({
		description: 'Only reductions in one of these statuses',
	}),
	reasons: queryArray(earningsReductionReasonSchema).meta({
		description: 'Only reductions with one of these reasons',
	}),
	query: searchQuery(
		'Host organization name, machine name or creator email fragment, or an exact reduction id, organization id, machine id, host key, sanctions case id or customer refund id'
	),
});

export type ListAdminEarningsReductionsQueryDto = z.output<
	typeof listAdminEarningsReductionsQuerySchema
>;

const adminHostKeySchema = contract(
	'AdminHostKey',
	z.object({
		address: evmAddress,
		machineId: z.uuid(),
		machineName: z.string(),
		retiredAt: nullableTimestamp.meta({
			description:
				'When the machine stopped using the key; earnings posted to it can still be locked',
		}),
	})
);

export const adminHostKeyListSchema = contract(
	'AdminHostKeyList',
	z.object({
		items: z.array(adminHostKeySchema).meta({
			description:
				'Host keys of the machines of one organization, keys in use first',
		}),
	})
);

export type AdminHostKeyListDto = z.input<typeof adminHostKeyListSchema>;

export const listAdminHostKeysQuerySchema = z.strictObject({
	organizationId: z.uuid().meta({ description: 'The host organization' }),
});

export type ListAdminHostKeysQueryDto = z.output<
	typeof listAdminHostKeysQuerySchema
>;

export function toAdminHostKeyListDto(
	keys: readonly OwnedHostKey[]
): AdminHostKeyListDto {
	return {
		items: keys.map((key) => ({
			address: key.address,
			machineId: key.machineId,
			machineName: key.machineName,
			retiredAt:
				key.retiredAt === null ? null : new Date(key.retiredAt).toISOString(),
		})),
	};
}
