/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	ForbiddenException,
	Injectable,
} from '@nestjs/common';
import { type Address, isAddressEqual } from 'viem';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { HostNoticeKind } from '../../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../../notification/events/host-notice.event';
import {
	enqueueHostNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import {
	HELD_FUND,
	HELD_FUND_LABEL,
	HeldFundsErrorCode,
} from '../../constants/held-funds.constants';
import { PaymentWalletErrorCode } from '../../constants/payment-wallet.constants';
import type { LinkPaymentWalletDto } from '../../dto/wallets/payment-wallet.dto';
import { PaymentWallet } from '../../entities/wallets/payment-wallet.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsStatus } from '../../enums/sanctions/sanctions-status.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { hostFundsHeld } from '../../queries/funds/held-funds.query';
import { payoutWalletPinned } from '../../queries/payouts/pinned-payout-wallet.query';
import type { SanctionsScreening } from '../../types/sanctions.types';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import {
	SanctionsSubjectService,
	type SubjectObservation,
} from '../sanctions/sanctions-subject.service';
import { SettlementWakeService } from '../settlement-wake.service';
import { SanctionsScreeningService } from './sanctions-screening.service';
import { SiweLinkService } from './siwe-link.service';

function addressInUse(): ConflictException {
	return new ConflictException({
		code: PaymentWalletErrorCode.ADDRESS_IN_USE,
		message: 'Another organization already linked this wallet',
	});
}

type WalletScreening = Pick<
	PaymentWallet,
	'sanctionsStatus' | 'sanctionsCheckedAt'
>;

const UNSCREENED: WalletScreening = {
	sanctionsStatus: SanctionsStatus.UNCHECKED,
	sanctionsCheckedAt: null,
};

function payoutWalletSubject(
	organizationId: string,
	address: Address
): SubjectObservation {
	return {
		kind: SanctionsSubjectKind.PAYOUT_WALLET,
		reference: address.toLowerCase(),
		organizationId,
		side: SanctionsCaseSide.HOST,
		address,
	};
}

function addressSanctioned(): ForbiddenException {
	return new ForbiddenException({
		code: PaymentWalletErrorCode.ADDRESS_SANCTIONED,
		message: 'The wallet appears on a sanctions list and cannot be linked',
	});
}

function payoutEarningsHeld(): ConflictException {
	const heldFunds = [HELD_FUND.HOST_EARNINGS];
	return new ConflictException({
		code: HeldFundsErrorCode.PAYOUT_WALLET_HOLDS_FUNDS,
		message: `The organization still holds ${heldFunds.map((fund) => HELD_FUND_LABEL[fund]).join(', ')}. Pay them out, or link a different payout wallet instead of unlinking this one.`,
		heldFunds,
	});
}

@Injectable()
export class PaymentWalletService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly siwe: SiweLinkService,
		private readonly sanctions: SanctionsScreeningService,
		private readonly subjects: SanctionsSubjectService,
		private readonly settlementWakes: SettlementWakeService
	) {}

	list(organizationId: string): Promise<PaymentWallet[]> {
		return this.entityManager.fork().find(PaymentWallet, { organizationId });
	}

	async link(
		organizationId: string,
		userId: string,
		proof: LinkPaymentWalletDto
	): Promise<PaymentWallet> {
		const address = await this.siwe.verify(organizationId, proof);
		await this.assertNotSanctioned(
			organizationId,
			address,
			await this.sanctions.screenAddress(address, organizationId)
		);
		return this.record(
			{ organizationId, linkedByUserId: userId, address },
			async (manager) => {
				await this.sanctions.assertAvailable(
					manager,
					LockMode.PESSIMISTIC_READ
				);
				const screening = await this.subjects.observeIn(
					manager,
					payoutWalletSubject(organizationId, address)
				);
				if (screening.strength !== null) throw addressSanctioned();
				return {
					sanctionsStatus: SanctionsStatus.CLEAR,
					sanctionsCheckedAt: await databaseNow(manager),
				};
			}
		);
	}

	private async assertNotSanctioned(
		organizationId: string,
		address: Address,
		screening: SanctionsScreening
	): Promise<void> {
		if (screening.strength === null) return;
		await this.subjects.observe(payoutWalletSubject(organizationId, address));
		throw addressSanctioned();
	}

	recordUnscreened(
		organizationId: string,
		linkedByUserId: string,
		address: Address
	): Promise<PaymentWallet> {
		return this.record(
			{ organizationId, linkedByUserId, address },
			async () => UNSCREENED
		);
	}

	async unlinkMemberWallet(
		organizationId: string,
		userId: string | null
	): Promise<boolean> {
		return this.entityManager.fork().transactional(async (manager) => {
			const wallet = await manager.findOne(
				PaymentWallet,
				{ organizationId, linkedByUserId: userId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!wallet) return false;
			await manager.nativeDelete(PaymentWallet, { id: wallet.id });
			await this.settlementWakes.wakeOrganizationMachines(
				manager,
				organizationId
			);
			return true;
		});
	}

	private async record(
		link: Pick<PaymentWallet, 'organizationId' | 'linkedByUserId' | 'address'>,
		screen: (manager: EntityManager) => Promise<WalletScreening>
	): Promise<PaymentWallet> {
		const { organizationId, linkedByUserId, address } = link;
		try {
			return await this.entityManager.fork().transactional(async (manager) => {
				const screening = await screen(manager);
				const holder = await manager.findOne(PaymentWallet, { address });
				if (holder && holder.organizationId !== organizationId) {
					throw addressInUse();
				}
				const verifiedAt = await databaseNow(manager);
				const fields = { ...screening, address, linkedByUserId, verifiedAt };
				const current = await manager.findOne(
					PaymentWallet,
					{ organizationId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (current && !isAddressEqual(current.address, address)) {
					await this.notifyPayoutWalletChanged(
						manager,
						organizationId,
						current.id,
						address,
						verifiedAt
					);
				}
				const wallet = current
					? manager.assign(current, fields)
					: manager.create(PaymentWallet, { organizationId, ...fields });
				await this.settlementWakes.wakeOrganizationMachines(
					manager,
					organizationId
				);
				return wallet;
			});
		} catch (error) {
			if (isUniqueViolation(error)) throw addressInUse();
			throw error;
		}
	}

	private notifyPayoutWalletChanged(
		manager: EntityManager,
		organizationId: string,
		walletId: string,
		address: Address,
		changedAt: Date
	): Promise<void> {
		const kind = HostNoticeKind.PAYOUT_WALLET_CHANGED;
		return enqueueHostNotice(
			manager,
			new HostNoticeEvent(
				organizationId,
				noticeKey(kind, walletId, address, changedAt.getTime()),
				{ kind, payoutAddress: address },
				changedAt
			)
		);
	}

	private async assertUnlinkable(
		manager: EntityManager,
		organizationId: string,
		wallet: PaymentWallet
	): Promise<void> {
		const payouts = configuredPayouts(this.config);
		if (await hostFundsHeld(manager, payouts, organizationId)) {
			throw payoutEarningsHeld();
		}
		if (
			await payoutWalletPinned(manager, payouts, organizationId, wallet.address)
		) {
			throw new ConflictException({
				code: PaymentWalletErrorCode.PAYOUT_WALLET_PINNED,
				message:
					'Host keys of this organization are paid their earnings to this wallet. Link a different payout wallet so the machines move their payout to it instead of unlinking this one.',
			});
		}
	}

	async unlink(organizationId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const wallet = await manager.findOne(
				PaymentWallet,
				{ organizationId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!wallet) return;
			await this.assertUnlinkable(manager, organizationId, wallet);
			await manager.nativeDelete(PaymentWallet, { id: wallet.id });
			await this.settlementWakes.wakeOrganizationMachines(
				manager,
				organizationId
			);
		});
	}
}
