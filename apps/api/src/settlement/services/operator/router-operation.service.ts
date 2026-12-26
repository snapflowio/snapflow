/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Hash } from 'viem';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	ROUTER_OPERATION_RETRY_SECONDS,
	ROUTER_OPERATOR_REVERTS,
} from '../../constants/router-operation.constants';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import type { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import type { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import type {
	MarkSent,
	OperatorCall,
} from '../../types/operator-transaction.types';
import {
	contractRevertReason,
	isDefinitiveRevert,
} from '../../utils/chain-error.util';
import { RelayFeeQuoteService } from '../relay/relay-fee-quote.service';
import { OperatorTransactionService } from './operator-transaction.service';

export const RouterOutcome = {
	SENT: 'sent',
	DEFERRED: 'deferred',
	FEE_ABOVE_CAP: 'fee_above_cap',
	REVERTED: 'reverted',
} as const;

type RouterResult =
	| {
			outcome: Exclude<
				(typeof RouterOutcome)[keyof typeof RouterOutcome],
				typeof RouterOutcome.REVERTED
			>;
	  }
	| { outcome: typeof RouterOutcome.REVERTED; reason: string };

interface RouterOperation {
	kind: SettlementTransactionKind;
	maximumRelayFee: bigint;
	deferredReverts: ReadonlySet<string>;
	call: (relayFee: bigint) => Promise<Required<OperatorCall>>;
	markSent: MarkSent;
}

interface RecordedOperation {
	lastAttemptAt: Date | null;
	lastTransactionHash: Hash | null;
	failure: string | null;
}

@Injectable()
export class RouterOperationService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly quotes: RelayFeeQuoteService,
		private readonly transactions: OperatorTransactionService
	) {}

	async send(operation: RouterOperation): Promise<RouterResult> {
		try {
			return await this.sendPriced(operation);
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			const reason = contractRevertReason(error);
			if (ROUTER_OPERATOR_REVERTS.has(reason)) throw error;
			return operation.deferredReverts.has(reason)
				? { outcome: RouterOutcome.DEFERRED }
				: { outcome: RouterOutcome.REVERTED, reason };
		}
	}

	retryWaiting(
		operation: RecordedOperation | null,
		termsSetAt: Date,
		now: Date
	): boolean {
		if (!operation?.failure || !operation.lastAttemptAt) return false;
		return (
			operation.lastAttemptAt > termsSetAt &&
			now < addSeconds(operation.lastAttemptAt, ROUTER_OPERATION_RETRY_SECONDS)
		);
	}

	async lastTransactionStatus(
		manager: EntityManager,
		operation: RecordedOperation | null
	): Promise<SettlementTransactionStatus | null> {
		if (!operation?.lastTransactionHash || operation.failure !== null) {
			return null;
		}
		const transaction = await manager.findOne(
			SettlementTransaction,
			{ transactionHash: operation.lastTransactionHash },
			{ fields: ['status'] }
		);
		return transaction?.status ?? null;
	}

	private async sendPriced({
		kind,
		maximumRelayFee,
		call,
		markSent,
	}: RouterOperation): Promise<RouterResult> {
		const priced = await call(maximumRelayFee);
		const relayFee = this.quotes.cost(
			priced.gas,
			await this.quotes.transactionPricing({
				account: this.config.get('settlement.relayerAddress'),
				...priced,
			})
		);
		if (relayFee > maximumRelayFee) {
			return { outcome: RouterOutcome.FEE_ABOVE_CAP };
		}
		await this.transactions.send(kind, await call(relayFee), {}, markSent);
		return { outcome: RouterOutcome.SENT };
	}
}
