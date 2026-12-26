/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { type Address, isAddressEqual } from 'viem';
import { HostNoticeKind } from '../../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../../notification/events/host-notice.event';
import {
	enqueueHostNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import type { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { hostKeyOwner } from '../../queries/host-keys.query';
import { readyPayoutWallet } from '../../queries/payouts/payout-wallet.query';
import type { PayoutsLogOf } from '../../types/escrow.types';
import { chainTimestamp } from './escrow-event-record.util';

type PayoutChangeLog = PayoutsLogOf<
	'PayoutChangeScheduled' | 'PayoutChangeCancelled'
>;

export interface NoticedHostKey {
	machineId: string;
	organizationId: string;
}

export function pinPayout(account: SupplierAccount, payout: Address): void {
	account.payoutAddress = payout;
	account.pendingPayoutAddress = null;
	account.pendingEffectiveAt = null;
}

export function schedulePayoutChange(
	account: SupplierAccount,
	log: PayoutsLogOf<'PayoutChangeScheduled'>
): void {
	account.payoutAddress = log.args.current;
	account.pendingPayoutAddress = log.args.pending;
	account.pendingEffectiveAt = chainTimestamp(log.args.effectiveAt);
}

export function cancelPayoutChange(account: SupplierAccount): void {
	account.pendingPayoutAddress = null;
	account.pendingEffectiveAt = null;
}

export async function noticePayoutChange(
	manager: EntityManager,
	log: PayoutChangeLog,
	observedAt: Date
): Promise<NoticedHostKey | null> {
	const owner = await hostKeyOwner(manager, log.args.host);
	if (!owner) return null;
	const machine = {
		machineId: owner.machineId,
		machineName: owner.machineName,
		payoutAddress: log.args.pending,
	};
	const notice =
		log.eventName === 'PayoutChangeScheduled'
			? {
					kind: HostNoticeKind.PAYOUT_CHANGE_SCHEDULED,
					...machine,
					effectiveAt: chainTimestamp(log.args.effectiveAt).toISOString(),
					approved: await payoutWalletIs(
						manager,
						owner.organizationId,
						log.args.pending
					),
				}
			: { kind: HostNoticeKind.PAYOUT_CHANGE_CANCELLED, ...machine };
	await enqueueHostNotice(
		manager,
		new HostNoticeEvent(
			owner.organizationId,
			noticeKey(notice.kind, log.transactionHash, log.logIndex),
			notice,
			observedAt
		)
	);
	return { machineId: owner.machineId, organizationId: owner.organizationId };
}

async function payoutWalletIs(
	manager: EntityManager,
	organizationId: string,
	address: Address
): Promise<boolean> {
	const wallet = await readyPayoutWallet(manager, organizationId);
	return wallet !== null && isAddressEqual(wallet, address);
}
