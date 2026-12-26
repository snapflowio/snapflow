/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address, Hex } from 'viem';
import {
	EMPTY_ESCROW_ACCOUNT,
	EMPTY_ESCROW_CONTRACT_STATE,
	EMPTY_SUPPLIER_ACCOUNT,
} from '../../constants/escrow.constants';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { EscrowSigner } from '../../entities/delegated-signer/escrow-signer.entity';
import { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import { EscrowContractState } from '../../entities/escrow/escrow-contract-state.entity';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { PaymentVoucher } from '../../entities/vouchers/payment-voucher.entity';
import type {
	EscrowIdentity,
	EscrowProjectionContext,
} from '../../types/escrow.types';
import { hostKeyOwner } from '../host-keys.query';

export function projectionChannel(
	{ manager, escrow }: EscrowProjectionContext,
	channelId: Hex
): Promise<PaymentChannel | null> {
	return manager.findOne(PaymentChannel, { ...escrow, channelId });
}

export async function claimedVoucherSigner(
	{ manager }: EscrowProjectionContext,
	channel: PaymentChannel,
	cumulativeMicroUsd: bigint
): Promise<Address | null> {
	const voucher = await manager.findOne(
		PaymentVoucher,
		{
			paymentChannelId: channel.id,
			cumulativeMicroUsd: cumulativeMicroUsd.toString(),
		},
		{ fields: ['signerAddress'] }
	);
	return voucher?.signerAddress ?? null;
}

export async function projectionAccount(
	{ manager, escrow }: EscrowProjectionContext,
	address: Address
): Promise<EscrowAccount> {
	const existing = await manager.findOne(EscrowAccount, {
		...escrow,
		address,
	});
	if (existing) return existing;
	const created = manager.create(EscrowAccount, {
		...escrow,
		address,
		...EMPTY_ESCROW_ACCOUNT,
	});
	await manager.flush();
	return created;
}

export function projectionSigner(
	{ manager, escrow }: EscrowProjectionContext,
	signerAddress: Address
): Promise<EscrowSigner | null> {
	return manager.findOne(EscrowSigner, { ...escrow, signerAddress });
}

export async function requiredProjectionSigner(
	context: EscrowProjectionContext,
	signerAddress: Address
): Promise<EscrowSigner> {
	const grant = await projectionSigner(context, signerAddress);
	if (!grant) {
		throw new Error(`Escrow signer ${signerAddress} was never authorized`);
	}
	return grant;
}

export async function projectionContractState({
	manager,
	escrow,
}: EscrowProjectionContext): Promise<EscrowContractState> {
	const existing = await manager.findOne(EscrowContractState, escrow);
	if (existing) return existing;
	const created = manager.create(EscrowContractState, {
		...escrow,
		...EMPTY_ESCROW_CONTRACT_STATE,
	});
	await manager.flush();
	return created;
}

export async function projectionSupplierAccount(
	manager: EntityManager,
	payouts: EscrowIdentity,
	hostAddress: Address,
	syncedBlock: number
): Promise<SupplierAccount> {
	const existing = await manager.findOne(SupplierAccount, {
		...payouts,
		hostAddress,
	});
	if (existing) {
		existing.syncedBlock = syncedBlock;
		return existing;
	}
	const owner = await hostKeyOwner(manager, hostAddress);
	const created = manager.create(SupplierAccount, {
		...payouts,
		hostAddress,
		hostOrganizationId: owner?.organizationId ?? null,
		machineId: owner?.machineId ?? null,
		syncedBlock,
		...EMPTY_SUPPLIER_ACCOUNT,
	});
	await manager.flush();
	return created;
}
