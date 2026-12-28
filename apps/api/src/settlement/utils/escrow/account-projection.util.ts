/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SuspensionReason,
	type SuspensionReasonValue,
} from '@snapflow/contracts/escrow';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import { AccountSuspensionReason } from '../../enums/escrow/account-suspension-reason.enum';
import { EscrowBucket } from '../../enums/escrow/escrow-bucket.enum';
import { projectionAccount } from '../../queries/escrow/escrow-projection-records.query';
import type {
	EscrowLogOf,
	EscrowProjectionContext,
	ProjectedSettlementEvent,
} from '../../types/escrow.types';
import { chainTimestamp } from './escrow-event-record.util';
import { adjustAmount, movement, projected } from './escrow-projection.util';

const SUSPENSION_REASONS: Readonly<
	Record<SuspensionReasonValue, AccountSuspensionReason>
> = {
	[SuspensionReason.Fraud]: AccountSuspensionReason.FRAUD,
	[SuspensionReason.UnauthorizedUse]: AccountSuspensionReason.UNAUTHORIZED_USE,
};

export async function projectDeposited(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'Deposited'>
): Promise<ProjectedSettlementEvent> {
	const { customer, amount } = log.args;
	adjustAmount(
		await projectionAccount(context, customer),
		'freeMicroUsd',
		amount
	);
	return projected({
		customerAddress: customer,
		movements: movement(EscrowBucket.EXTERNAL, EscrowBucket.FREE, amount),
	});
}

export async function projectWithdrawalRequested(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'WithdrawalRequested'>
): Promise<ProjectedSettlementEvent> {
	const { account: address, amount, pending, unlockAt } = log.args;
	const account = await projectionAccount(context, address);
	adjustAmount(account, 'freeMicroUsd', -amount);
	account.pendingMicroUsd = pending.toString();
	account.withdrawalUnlockAt = chainTimestamp(unlockAt);
	return projected({
		customerAddress: address,
		movements: movement(EscrowBucket.FREE, EscrowBucket.PENDING, amount),
	});
}

export async function projectWithdrawalCancelled(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'WithdrawalCancelled'>
): Promise<ProjectedSettlementEvent> {
	const { account: address, amount } = log.args;
	const account = await projectionAccount(context, address);
	adjustAmount(account, 'freeMicroUsd', amount);
	account.pendingMicroUsd = ZERO_MICRO_USD;
	account.withdrawalUnlockAt = null;
	return projected({
		customerAddress: address,
		movements: movement(EscrowBucket.PENDING, EscrowBucket.FREE, amount),
	});
}

export async function projectWithdrawn(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'Withdrawn'>
): Promise<ProjectedSettlementEvent> {
	const { account: address, amount } = log.args;
	const account = await projectionAccount(context, address);
	adjustAmount(account, 'pendingMicroUsd', -amount);
	account.withdrawalUnlockAt = null;
	return projected({
		customerAddress: address,
		movements: movement(EscrowBucket.PENDING, EscrowBucket.EXTERNAL, amount),
	});
}

export async function projectAccountSuspended(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'AccountSuspended'>
): Promise<ProjectedSettlementEvent> {
	const { account: address, reason, endsAt } = log.args;
	context.manager.assign(await projectionAccount(context, address), {
		suspensionEndsAt: chainTimestamp(endsAt),
		suspensionReason: SUSPENSION_REASONS[reason],
		suspensionUsed: true,
	});
	return projected({ customerAddress: address });
}

export async function projectSuspensionLifted(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'SuspensionLifted'>
): Promise<ProjectedSettlementEvent> {
	const address = log.args.account;
	context.manager.assign(await projectionAccount(context, address), {
		suspensionEndsAt: null,
		suspensionReason: null,
	});
	return projected({ customerAddress: address });
}

export async function projectDepositsDenied(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'DepositsDenied' | 'DepositsAllowed'>
): Promise<ProjectedSettlementEvent> {
	const address = log.args.account;
	(await projectionAccount(context, address)).depositDeniedAt =
		log.eventName === 'DepositsDenied' ? context.blockTimestamp : null;
	return projected({ customerAddress: address });
}
