/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { CONSUMPTION_TAX_REMITTANCE_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { maxBigInt, minBigInt } from '../../common/utils/fixed-point.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	CONSUMPTION_TAX_OPEN_RETURN_QUARTERS,
	CONSUMPTION_TAX_REMITTANCE,
	CONSUMPTION_TAX_RETURN_DUE_MONTHS,
	ConsumptionTaxRemittanceErrorCode,
	ConsumptionTaxReturnState,
} from '../constants/consumption-tax-report.constants';
import {
	type ConsumptionTaxRemittanceDto,
	type ConsumptionTaxRemittancesDto,
	type RecordConsumptionTaxRemittanceDto,
	type ReverseConsumptionTaxRemittanceDto,
	toConsumptionTaxRemittanceDto,
} from '../dto/consumption-tax-remittance.dto';
import { ConsumptionTaxRemittance } from '../entities/consumption-tax-remittance.entity';
import { consumptionTaxReturn } from '../queries/consumption-tax-return.query';
import { openConsumptionTaxMicroUsd } from '../queries/ledger-balance.query';
import { consumptionTaxRemittancePosting } from '../utils/ledger/consumption-tax-remittance-posting.util';
import {
	quarterLabel,
	quarterPeriod,
	quartersBefore,
} from '../utils/reporting/consumption-tax-quarter.util';
import { returnTaxMicroUsd } from '../utils/reporting/consumption-tax-return.util';
import { BillingLedgerService } from './ledger/billing-ledger.service';

interface QuarterStanding {
	filedAt: Date | null;
	remittances: ConsumptionTaxRemittance[];
	reversals: ReadonlyMap<string, string>;
	chargedMicroUsd: bigint;
	remittedMicroUsd: bigint;
	openLiabilityMicroUsd: bigint;
	dueMicroUsd: bigint;
}

export interface OpenConsumptionTaxReturn {
	readonly quarter: string;
	readonly state: ConsumptionTaxReturnState;
	readonly deadline: Date;
}

function openReturnState(
	standing: Pick<QuarterStanding, 'filedAt' | 'chargedMicroUsd' | 'dueMicroUsd'>
): ConsumptionTaxReturnState | null {
	if (standing.filedAt === null) {
		return standing.chargedMicroUsd === 0n
			? null
			: ConsumptionTaxReturnState.UNFILED;
	}
	return standing.dueMicroUsd > 0n ? ConsumptionTaxReturnState.UNPAID : null;
}

function returnDeadline(quarterEnd: Date): Date {
	const deadline = new Date(quarterEnd);
	deadline.setUTCMonth(
		deadline.getUTCMonth() + CONSUMPTION_TAX_RETURN_DUE_MONTHS
	);
	return deadline;
}

function reversalsOf(
	remittances: readonly ConsumptionTaxRemittance[]
): Map<string, string> {
	return new Map(
		remittances.flatMap(({ id, reversesRemittanceId }) =>
			reversesRemittanceId === null ? [] : [[reversesRemittanceId, id]]
		)
	);
}

@Injectable()
export class ConsumptionTaxRemittanceService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly ledger: BillingLedgerService
	) {}

	async list(quarter: string): Promise<ConsumptionTaxRemittancesDto> {
		const standing = await this.standing(this.entityManager.fork(), quarter);
		return {
			quarter,
			filedAt: standing.filedAt?.toISOString() ?? null,
			chargedMicroUsd: standing.chargedMicroUsd.toString(),
			remittedMicroUsd: standing.remittedMicroUsd.toString(),
			outstandingMicroUsd: (
				standing.chargedMicroUsd - standing.remittedMicroUsd
			).toString(),
			openLiabilityMicroUsd: standing.openLiabilityMicroUsd.toString(),
			dueMicroUsd: standing.dueMicroUsd.toString(),
			items: standing.remittances.map((remittance) =>
				toConsumptionTaxRemittanceDto(
					remittance,
					standing.reversals.get(remittance.id) ?? null
				)
			),
		};
	}

	record(
		quarter: string,
		input: RecordConsumptionTaxRemittanceDto,
		userId: string
	): Promise<ConsumptionTaxRemittanceDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			await this.lock(manager);
			const standing = await this.standing(manager, quarter);
			if (standing.filedAt === null) {
				throw new ConflictException({
					code: ConsumptionTaxRemittanceErrorCode.PERIOD_UNFILED,
					message: `The return of ${quarter} is not filed; file it first so the payment settles figures that no longer change`,
				});
			}
			const recorded = standing.remittances.find(
				({ id, paymentReference, reversesRemittanceId }) =>
					reversesRemittanceId === null &&
					!standing.reversals.has(id) &&
					paymentReference === input.paymentReference
			);
			if (recorded) {
				if (recorded.amountMicroUsd === input.amountMicroUsd) {
					return toConsumptionTaxRemittanceDto(recorded, null);
				}
				throw new ConflictException({
					code: ConsumptionTaxRemittanceErrorCode.REFERENCE_REUSED,
					message: `Payment ${input.paymentReference} is already recorded for ${quarter} with ${recorded.amountMicroUsd} micro-USD; reverse it to record another amount`,
				});
			}
			if (BigInt(input.amountMicroUsd) > standing.dueMicroUsd) {
				throw new ConflictException({
					code: ConsumptionTaxRemittanceErrorCode.EXCEEDS_DUE,
					message: `The return of ${quarter} still owes ${standing.chargedMicroUsd - standing.remittedMicroUsd} micro-USD of VAT and ${standing.openLiabilityMicroUsd} micro-USD are open over all quarters; a payment of ${input.amountMicroUsd} micro-USD is more than that`,
				});
			}
			const remittance = await this.insert(manager, {
				quarter,
				amountMicroUsd: input.amountMicroUsd,
				paymentReference: input.paymentReference,
				note: input.note ?? null,
				recordedByUserId: userId,
				reversesRemittanceId: null,
			});
			return toConsumptionTaxRemittanceDto(remittance, null);
		});
	}

	reverse(
		quarter: string,
		remittanceId: string,
		input: ReverseConsumptionTaxRemittanceDto,
		userId: string
	): Promise<ConsumptionTaxRemittanceDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			await this.lock(manager);
			const remittance = await manager.findOne(ConsumptionTaxRemittance, {
				id: remittanceId,
				quarter,
			});
			if (!remittance) {
				throw new NotFoundException({
					code: ConsumptionTaxRemittanceErrorCode.NOT_FOUND,
					message: `${quarter} has no recorded VAT payment ${remittanceId}`,
				});
			}
			if (remittance.reversesRemittanceId !== null) {
				throw new ConflictException({
					code: ConsumptionTaxRemittanceErrorCode.NOT_REVERSIBLE,
					message:
						'This row is itself a reversal; record the payment again instead',
				});
			}
			const reversed = await manager.findOne(ConsumptionTaxRemittance, {
				reversesRemittanceId: remittance.id,
			});
			if (reversed) return toConsumptionTaxRemittanceDto(reversed, null);
			const reversal = await this.insert(manager, {
				quarter,
				amountMicroUsd: remittance.amountMicroUsd,
				paymentReference: remittance.paymentReference,
				note: input.note,
				recordedByUserId: userId,
				reversesRemittanceId: remittance.id,
			});
			return toConsumptionTaxRemittanceDto(reversal, null);
		});
	}

	async openReturns(now: Date): Promise<OpenConsumptionTaxReturn[]> {
		const manager = this.entityManager.fork();
		const currentQuarter = quarterPeriod(quarterLabel(now)).from;
		const open: OpenConsumptionTaxReturn[] = [];
		for (
			let quartersBack = 1;
			quartersBack <= CONSUMPTION_TAX_OPEN_RETURN_QUARTERS;
			quartersBack += 1
		) {
			const quarter = quarterLabel(
				quartersBefore(currentQuarter, quartersBack)
			);
			const standing = await this.standing(manager, quarter);
			const state = openReturnState(standing);
			if (state === null) continue;
			open.push({
				quarter,
				state,
				deadline: returnDeadline(quarterPeriod(quarter).to),
			});
		}
		return open;
	}

	private lock(manager: EntityManager): Promise<void> {
		return lockAdvisoryKey(
			manager,
			CONSUMPTION_TAX_REMITTANCE.LOCK_KEY,
			CONSUMPTION_TAX_REMITTANCE_LOCK_NAMESPACE
		);
	}

	private async insert(
		manager: EntityManager,
		row: Omit<ConsumptionTaxRemittance, 'id' | 'createdAt'>
	): Promise<ConsumptionTaxRemittance> {
		const remittance = manager.create(ConsumptionTaxRemittance, {
			...row,
			id: randomUUID(),
			createdAt: await databaseNow(manager),
		});
		await manager.flush();
		await this.ledger.post(
			manager,
			consumptionTaxRemittancePosting(remittance)
		);
		return remittance;
	}

	private async standing(
		manager: EntityManager,
		quarter: string
	): Promise<QuarterStanding> {
		const remittances = await manager.find(
			ConsumptionTaxRemittance,
			{ quarter },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
		const reversals = reversalsOf(remittances);
		const { filedAt, figures } = await consumptionTaxReturn(manager, quarter);
		const chargedMicroUsd = returnTaxMicroUsd(figures);
		const remittedMicroUsd = remittances.reduce(
			(total, { id, amountMicroUsd, reversesRemittanceId }) =>
				reversesRemittanceId === null && !reversals.has(id)
					? total + BigInt(amountMicroUsd)
					: total,
			0n
		);
		const openLiabilityMicroUsd = await openConsumptionTaxMicroUsd(manager);
		return {
			filedAt,
			remittances,
			reversals,
			chargedMicroUsd,
			remittedMicroUsd,
			openLiabilityMicroUsd,
			dueMicroUsd:
				filedAt === null
					? 0n
					: maxBigInt(
							0n,
							minBigInt(
								chargedMicroUsd - remittedMicroUsd,
								openLiabilityMicroUsd
							)
						),
		};
	}
}
