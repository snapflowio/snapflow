/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettingsService } from '../../../settings/services/settings.service';
import type {
	HostEarningsSummaryDto,
	HostMachineEarningsListDto,
	HostOffsetPageDto,
	HostPostingPageDto,
	HostReductionPageDto,
	HostWithdrawalPageDto,
	ListHostEarningsQueryDto,
	ListHostPostingsQueryDto,
} from '../../dto/payouts/host-earnings.dto';
import { EarningsPosting } from '../../entities/earnings/earnings-posting.entity';
import { EarningsPostingItem } from '../../entities/earnings/earnings-posting-item.entity';
import { EarningsReduction } from '../../entities/earnings/earnings-reduction.entity';
import { HostOffset } from '../../entities/earnings/host-offset.entity';
import { HostWithdrawal } from '../../entities/payouts/host-withdrawal.entity';
import {
	hostMachineEarnings,
	hostYearTotals,
	postedByFilter,
	postingCharges,
} from '../../queries/payouts/host-earnings-history.query';
import {
	organizationHeldReasons,
	organizationUnpostedEarnings,
} from '../../queries/payouts/unposted-earnings.query';
import { organizationBlockedMicroUsd } from '../../queries/sanctions/sanctions-enforcement.query';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { HostTaxStatusService } from './host-tax-status.service';
import { HostWithdrawalService } from './host-withdrawal.service';
import { PayoutReadinessService } from './payout-readiness.service';
import { SupplierAccountService } from './supplier-account.service';

const NEWEST_FIRST = { createdAt: QueryOrder.DESC, id: QueryOrder.DESC };

function utcYearStart(at: Date): Date {
	return new Date(Date.UTC(at.getUTCFullYear(), 0, 1));
}

type EarningsWindow = Pick<ListHostEarningsQueryDto, 'from' | 'to'>;

function between({ from, to }: EarningsWindow) {
	return {
		...(from ? { $gte: from } : {}),
		...(to ? { $lte: to } : {}),
	};
}

function createdIn(window: EarningsWindow) {
	return window.from || window.to ? { createdAt: between(window) } : {};
}

function createdOrSettledIn(window: EarningsWindow) {
	return window.from || window.to
		? {
				$or: [{ createdAt: between(window) }, { settledAt: between(window) }],
			}
		: {};
}

function earliest(dates: readonly (Date | null)[]): Date | null {
	return dates.reduce<Date | null>(
		(first, date) =>
			date !== null && (first === null || date < first) ? date : first,
		null
	);
}

@Injectable()
export class HostEarningsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly suppliers: SupplierAccountService,
		private readonly readiness: PayoutReadinessService,
		private readonly taxStatuses: HostTaxStatusService,
		private readonly withdrawalRequests: HostWithdrawalService
	) {}

	async summary(organizationId: string): Promise<HostEarningsSummaryDto> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const [
			accounts,
			unposted,
			heldReasons,
			totals,
			payoutReadiness,
			taxStatus,
			blockedMicroUsd,
			settings,
			withdrawal,
		] = await Promise.all([
			this.suppliers.projectedForOrganization(organizationId, manager),
			organizationUnpostedEarnings(manager, organizationId),
			organizationHeldReasons(manager, organizationId),
			hostYearTotals(
				manager,
				organizationId,
				configuredPayouts(this.config).chainId,
				utcYearStart(now)
			),
			this.readiness.forOrganization(organizationId, manager),
			this.taxStatuses.status(manager, organizationId),
			organizationBlockedMicroUsd(manager, organizationId),
			this.settings.get(),
			this.withdrawalRequests.status(organizationId),
		]);
		return {
			accruedUnpostedMicroUsd: MicroUsd.sum([
				MicroUsd.parse(unposted.fundedMicroUsd),
				MicroUsd.parse(unposted.heldMicroUsd),
			]).toString(),
			unsignedMicroUsd: unposted.unsignedMicroUsd,
			heldReasons,
			lockedMicroUsd: MicroUsd.sum(
				accounts.map((account) => MicroUsd.parse(account.lockedMicroUsd))
			).toString(),
			availableMicroUsd: MicroUsd.sum(
				accounts.map((account) => MicroUsd.parse(account.availableMicroUsd))
			).toString(),
			nextUnlockAt: toIsoStringOrNull(
				earliest(accounts.map((account) => account.nextUnlockAt))
			),
			postedThisYearMicroUsd: totals.postedMicroUsd,
			withdrawnThisYearMicroUsd: totals.withdrawnMicroUsd,
			blockedMicroUsd,
			payoutMinimumMicroUsd: MicroUsd.fromCents(
				settings.hostPayoutMinimumCents
			).toString(),
			payoutReadiness,
			taxStatus,
			withdrawal,
		};
	}

	async postings(
		organizationId: string,
		query: ListHostPostingsQueryDto
	): Promise<HostPostingPageDto> {
		const manager = this.entityManager.fork();
		const page = await findCursorPage(manager, EarningsPostingItem, {
			where: {
				hostOrganizationId: organizationId,
				...(query.machineId ? { machineId: query.machineId } : {}),
				...(query.from ? { unlockAt: { $gte: query.from } } : {}),
				...(query.to ? postedByFilter(query.to) : {}),
			},
			orderBy: NEWEST_FIRST,
			cursor: query.cursor,
			limit: query.limit,
		});
		const itemIds = page.items.map(({ id }) => id);
		const [postings, charges] = await Promise.all([
			manager.find(EarningsPosting, {
				id: { $in: page.items.map(({ postingId }) => postingId) },
			}),
			postingCharges(manager, itemIds),
		]);
		const postingById = new Map(
			postings.map((posting) => [posting.id, posting])
		);
		return {
			items: page.items.map((item) => {
				const posting = postingById.get(item.postingId);
				if (!posting) {
					throw new Error(
						`Earnings posting ${item.postingId} of item ${item.id} is missing`
					);
				}
				return {
					id: item.id,
					machineId: item.machineId,
					hostAddress: item.hostAddress,
					amountMicroUsd: item.amountMicroUsd,
					unlockAt: item.unlockAt.toISOString(),
					status: posting.status,
					postedAt: toIsoStringOrNull(posting.postedAt),
					charges: charges
						.filter(({ postingItemId }) => postingItemId === item.id)
						.map(({ postingItemId: _, ...charge }) => charge),
				};
			}),
			nextCursor: page.nextCursor,
		};
	}

	async machineEarnings(
		organizationId: string
	): Promise<HostMachineEarningsListDto> {
		return {
			items: await hostMachineEarnings(
				this.entityManager.fork(),
				organizationId
			),
		};
	}

	async reductions(
		organizationId: string,
		query: ListHostEarningsQueryDto
	): Promise<HostReductionPageDto> {
		const page = await findCursorPage(
			this.entityManager.fork(),
			EarningsReduction,
			{
				where: {
					hostOrganizationId: organizationId,
					...createdOrSettledIn(query),
				},
				orderBy: NEWEST_FIRST,
				cursor: query.cursor,
				limit: query.limit,
			}
		);
		return {
			items: page.items.map((reduction) => ({
				id: reduction.id,
				hostAddress: reduction.hostAddress,
				amountMicroUsd: reduction.amountMicroUsd,
				reducedMicroUsd: reduction.reducedMicroUsd,
				settledAt: toIsoStringOrNull(reduction.settledAt),
				reason: reduction.reason,
				ref: reduction.ref,
				chargeIds: reduction.chargeIds,
				customerRefundId: reduction.customerRefundId,
				createdAt: reduction.createdAt.toISOString(),
			})),
			nextCursor: page.nextCursor,
		};
	}

	async offsets(
		organizationId: string,
		query: ListHostEarningsQueryDto
	): Promise<HostOffsetPageDto> {
		const page = await findCursorPage(this.entityManager.fork(), HostOffset, {
			where: { hostOrganizationId: organizationId, ...createdIn(query) },
			orderBy: NEWEST_FIRST,
			cursor: query.cursor,
			limit: query.limit,
		});
		return {
			items: page.items.map((offset) => ({
				id: offset.id,
				amountMicroUsd: offset.amountMicroUsd,
				remainingMicroUsd: offset.remainingMicroUsd,
				reason: offset.reason,
				earningsReductionId: offset.earningsReductionId,
				customerRefundId: offset.customerRefundId,
				chargeIds: offset.chargeIds,
				createdAt: offset.createdAt.toISOString(),
				expiresAt: offset.expiresAt.toISOString(),
			})),
			nextCursor: page.nextCursor,
		};
	}

	async withdrawals(
		organizationId: string,
		query: ListHostEarningsQueryDto
	): Promise<HostWithdrawalPageDto> {
		const page = await findCursorPage(
			this.entityManager.fork(),
			HostWithdrawal,
			{
				where: {
					chainId: configuredPayouts(this.config).chainId,
					hostOrganizationId: organizationId,
					...(query.from || query.to ? { blockTime: between(query) } : {}),
				},
				orderBy: NEWEST_FIRST,
				cursor: query.cursor,
				limit: query.limit,
			}
		);
		return {
			items: page.items.map((withdrawal) => ({
				id: withdrawal.id,
				hostAddress: withdrawal.hostAddress,
				payoutAddress: withdrawal.payoutAddress,
				amountMicroUsd: withdrawal.amountMicroUsd,
				relayFeeMicroUsd: withdrawal.relayFeeMicroUsd,
				source: withdrawal.source,
				transactionHash: withdrawal.txHash,
				at: withdrawal.blockTime.toISOString(),
			})),
			nextCursor: page.nextCursor,
		};
	}
}
