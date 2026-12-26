/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Inject,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { type Address, keccak256, type PublicClient, stringToHex } from 'viem';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { HostNoticeKind } from '../../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../../notification/events/host-notice.event';
import {
	enqueueHostNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import { RefundErrorCode } from '../../constants/earnings.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import {
	type CreateEarningsReductionDto,
	type EarningsReductionResultDto,
	toEarningsReductionResultDto,
} from '../../dto/earnings/earnings-reduction.dto';
import { EarningsReduction } from '../../entities/earnings/earnings-reduction.entity';
import type { HostOffset } from '../../entities/earnings/host-offset.entity';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import { pendingReductions } from '../../queries/earnings/pending-reductions.query';
import { hostKeyOwner } from '../../queries/host-keys.query';
import {
	holdsBlockedEarnings,
	propertyHolder,
} from '../../queries/sanctions/property-holder.query';
import { offsetShortfall } from '../../utils/earnings/host-offset.util';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { SupplierAccountService } from '../payouts/supplier-account.service';
import { MinedReductionService } from './mined-reduction.service';

export type HostReduction = Pick<
	EarningsReduction,
	| 'hostAddress'
	| 'hostOrganizationId'
	| 'reason'
	| 'chargeIds'
	| 'customerRefundId'
	| 'sanctionsCaseId'
	| 'createdByUserId'
> & { amountMicroUsd: bigint };

export interface HostReductionResult {
	reduction: EarningsReduction | null;
	offset: HostOffset | null;
}

type UnsentReductions = Partial<
	Pick<EarningsReduction, 'reason' | 'sanctionsCaseId'>
> &
	Pick<EarningsReduction, 'hostOrganizationId'>;

const NOTHING_TAKEN = '0';

@Injectable()
export class EarningsReductionService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly suppliers: SupplierAccountService,
		private readonly minedReductions: MinedReductionService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async create(
		manager: EntityManager,
		input: CreateEarningsReductionDto,
		userId: string
	): Promise<EarningsReductionResultDto> {
		const owner = await hostKeyOwner(manager, input.hostAddress);
		if (!owner) {
			throw new NotFoundException({
				code: RefundErrorCode.HOST_NOT_FOUND,
				message: 'No machine host key has this address',
			});
		}
		if (input.reason === EarningsReductionReason.SANCTIONS_BLOCK) {
			await this.assertPropertyHolder(
				manager,
				owner.organizationId,
				input.sanctionsCaseId
			);
		}
		const result = await this.reduce(manager, {
			hostAddress: input.hostAddress,
			hostOrganizationId: owner.organizationId,
			reason: input.reason,
			chargeIds: input.chargeIds ?? [],
			customerRefundId: null,
			sanctionsCaseId: input.sanctionsCaseId ?? null,
			createdByUserId: userId,
			amountMicroUsd: BigInt(input.amountMicroUsd),
		});
		if (!result.reduction && !result.offset) {
			throw new ConflictException({
				code: RefundErrorCode.NOTHING_LOCKED,
				message: 'Nothing is locked on this host key, so nothing was blocked',
			});
		}
		return toEarningsReductionResultDto(result);
	}

	async lockedAvailable(
		manager: EntityManager,
		hostAddresses: readonly Address[]
	): Promise<Map<Address, bigint>> {
		const hosts = [...new Set(hostAddresses)];
		if (hosts.length === 0) return new Map();
		await manager.find(
			SupplierAccount,
			{ ...configuredPayouts(this.config), hostAddress: { $in: hosts } },
			{
				fields: ['id'],
				orderBy: { id: 'asc' },
				lockMode: LockMode.PESSIMISTIC_WRITE,
			}
		);
		const pending = await pendingReductions(manager, hosts);
		const readAt = pending.some(
			({ transactionHashes }) => transactionHashes.length > 0
		)
			? await this.client.getBlockNumber()
			: undefined;
		const earnings = await this.suppliers.earningsMany(hosts, readAt);
		const mined =
			readAt === undefined
				? null
				: await this.minedReductions.taken(manager, pending, readAt);
		const outstanding = new Map<Address, bigint>();
		for (const reduction of pending) {
			if (mined?.has(reduction)) continue;
			outstanding.set(
				reduction.hostAddress,
				(outstanding.get(reduction.hostAddress) ?? 0n) +
					reduction.amountMicroUsd
			);
		}
		return new Map(
			hosts.map((host) => [
				host,
				maxBigInt(
					0n,
					(earnings.get(host)?.locked ?? 0n) - (outstanding.get(host) ?? 0n)
				),
			])
		);
	}

	async withdrawUnsent(
		manager: EntityManager,
		where: UnsentReductions
	): Promise<EarningsReduction[]> {
		const unsent = await manager.find(
			EarningsReduction,
			{ ...where, transactionId: null, settledAt: null },
			{ orderBy: { id: 'asc' }, lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (unsent.length === 0) return unsent;
		const now = await databaseNow(manager);
		for (const reduction of unsent) {
			manager.assign(reduction, {
				reducedMicroUsd: NOTHING_TAKEN,
				settledAt: now,
			});
		}
		await manager.flush();
		return unsent;
	}

	async reduce(
		manager: EntityManager,
		input: HostReduction
	): Promise<HostReductionResult> {
		const { amountMicroUsd, ...source } = input;
		const now = await databaseNow(manager);
		const locked =
			(await this.lockedAvailable(manager, [input.hostAddress])).get(
				input.hostAddress
			) ?? 0n;
		const fromLocked = minBigInt(amountMicroUsd, locked);
		const reduction =
			fromLocked > 0n
				? manager.create(EarningsReduction, {
						...source,
						id: randomUUID(),
						amountMicroUsd: fromLocked.toString(),
						ref: keccak256(stringToHex(randomUUID())),
						transactionId: null,
						reducedMicroUsd: null,
						settledAt: null,
						createdAt: now,
					})
				: null;
		const offset = offsetShortfall(
			manager,
			{
				hostOrganizationId: input.hostOrganizationId,
				reason: input.reason,
				earningsReductionId: reduction?.id ?? null,
				customerRefundId: input.customerRefundId,
				sanctionsCaseId: input.sanctionsCaseId,
				chargeIds: input.chargeIds,
				createdByUserId: input.createdByUserId,
			},
			amountMicroUsd - fromLocked,
			now
		);
		await manager.flush();
		const result = { reduction, offset };
		await this.notifyReduced(manager, input, result, now);
		return result;
	}

	private async notifyReduced(
		manager: EntityManager,
		{ hostOrganizationId, reason }: HostReduction,
		{ reduction, offset }: HostReductionResult,
		now: Date
	): Promise<void> {
		const source = reduction ?? offset;
		if (!source) return;
		const kind = HostNoticeKind.EARNINGS_REDUCED;
		await enqueueHostNotice(
			manager,
			new HostNoticeEvent(
				hostOrganizationId,
				noticeKey(kind, source.id),
				{
					kind,
					lockedMicroUsd: reduction?.amountMicroUsd ?? NOTHING_TAKEN,
					offsetMicroUsd: offset?.amountMicroUsd ?? NOTHING_TAKEN,
					reason,
				},
				now
			)
		);
	}

	private async assertPropertyHolder(
		manager: EntityManager,
		hostOrganizationId: string,
		sanctionsCaseId: string | undefined
	): Promise<void> {
		const property = await propertyHolder(manager, hostOrganizationId);
		if (!holdsBlockedEarnings(property)) {
			throw new BadRequestException({
				code: RefundErrorCode.SANCTIONS_CASE_REQUIRED,
				message:
					"A sanctions block needs a sanctions case that staff confirmed for the host's organization; it has none",
			});
		}
		if (property.holder.id === sanctionsCaseId) return;
		throw new BadRequestException({
			code: RefundErrorCode.SANCTIONS_CASE_REQUIRED,
			message: `The blocked property of the host's organization is held on sanctions case ${property.holder.id}; name that case so the blocked earnings are counted on it`,
		});
	}
}
