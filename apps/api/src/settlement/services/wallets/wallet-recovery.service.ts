/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { addOwnerCall } from '@snapflow/contracts/safe';
import { type Address, getAddress, isAddressEqual } from 'viem';
import type { TermsActor } from '../../../legal/utils/terms-acceptance.util';
import { TeamWalletErrorCode } from '../../constants/team-wallet.constants';
import type {
	RecoveryOwnerDto,
	SubmitRecoveryOwnerDto,
} from '../../dto/wallets/team-wallet.dto';
import type { PreparedWalletTransactionDto } from '../../dto/wallets/wallet-transaction.dto';
import type { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import type { TeamWalletOwner } from '../../entities/wallets/team-wallet-owner.entity';
import type { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';
import { RecoveryOwnerKind } from '../../enums/wallets/recovery-owner-kind.enum';
import { RecoveryStatus } from '../../enums/wallets/recovery-status.enum';
import {
	includesAddress,
	type RecoveryOwner,
} from '../../utils/wallets/wallet-recovery.util';
import { SiweLinkService } from './siwe-link.service';
import { TeamWalletService } from './team-wallet.service';
import { WalletTransactionService } from './wallet-transaction.service';

function invalidOwner(message: string): BadRequestException {
	return new BadRequestException({
		code: TeamWalletErrorCode.RECOVERY_OWNER_INVALID,
		message,
	});
}

@Injectable()
export class WalletRecoveryService {
	constructor(
		private readonly teamWallets: TeamWalletService,
		private readonly transactions: WalletTransactionService,
		private readonly siwe: SiweLinkService
	) {}

	async prepare(
		wallet: TeamWallet,
		owner: TeamWalletOwner,
		input: RecoveryOwnerDto,
		actor: TermsActor
	): Promise<PreparedWalletTransactionDto> {
		const recovery = await this.recoveryOwner(wallet, input);
		return this.transactions.prepare(
			wallet,
			owner,
			addOwnerCall(wallet.safeAddress, recovery.address),
			actor,
			recovery
		);
	}

	async submit(
		wallet: TeamWallet,
		owner: TeamWalletOwner,
		input: SubmitRecoveryOwnerDto,
		actor: TermsActor & { userId: string }
	): Promise<WalletTransaction> {
		const recovery = await this.recoveryOwner(wallet, input);
		if (recovery.kind === RecoveryOwnerKind.WALLET) {
			await this.assertControlled(wallet, recovery.address, input);
		}
		return this.transactions.submit(
			wallet,
			owner,
			{
				call: this.transactions.feePaid(
					addOwnerCall(wallet.safeAddress, recovery.address),
					BigInt(input.feeMicroUsd)
				),
				nonce: BigInt(input.nonce),
				signature: input.signature,
			},
			actor,
			recovery
		);
	}

	private async assertControlled(
		wallet: TeamWallet,
		owner: Address,
		input: SubmitRecoveryOwnerDto
	): Promise<void> {
		if (!input.ownerProof) {
			throw invalidOwner(
				'Sign the recovery owner message with the existing wallet first'
			);
		}
		const proven = await this.siwe.verifyRecoveryOwner(
			wallet.id,
			input.ownerProof
		);
		if (!isAddressEqual(proven, owner)) {
			throw invalidOwner(
				'The signed message proves control of a different wallet than the recovery owner'
			);
		}
	}

	private async recoveryOwner(
		wallet: TeamWallet,
		input: RecoveryOwnerDto
	): Promise<RecoveryOwner> {
		if (wallet.recoveryStatus !== RecoveryStatus.NONE) {
			throw new ConflictException({
				code: TeamWalletErrorCode.RECOVERY_OWNER_EXISTS,
				message: 'The team wallet already has or is adding a recovery owner',
			});
		}
		const address = getAddress(input.address);
		const { memberSigners } = await this.teamWallets.signers(wallet.id);
		if (
			isAddressEqual(address, wallet.safeAddress) ||
			includesAddress(memberSigners, address)
		) {
			throw invalidOwner(
				'The recovery owner must differ from the wallet and the keys of its team members'
			);
		}
		if (await this.transactions.controlledBySnapflow(address)) {
			throw invalidOwner(
				'Snapflow never recovers a wallet; choose a recovery owner only your team controls'
			);
		}
		return { address, kind: input.kind };
	}
}
