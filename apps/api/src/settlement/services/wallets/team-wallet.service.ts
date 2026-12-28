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
import {
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
	addOwnerCall,
	SAFE_OWNER_THRESHOLD,
	type SafeCall,
	SafeOperation,
	safeL2Abi,
} from '@snapflow/contracts/safe';
import { type Address, encodeFunctionData, isAddressEqual } from 'viem';
import { Passkey } from '../../../auth/entities/passkey.entity';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { OrganizationEvents } from '../../../organization/constants/organization-events.constants';
import { OrganizationCreatedEvent } from '../../../organization/events/organization-created.event';
import { TeamWalletErrorCode } from '../../constants/team-wallet.constants';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { TeamWalletOwner } from '../../entities/wallets/team-wallet-owner.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { RecoveryStatus } from '../../enums/wallets/recovery-status.enum';
import { TeamWalletOwnerStatus } from '../../enums/wallets/team-wallet-owner-status.enum';
import { storedPasskeyPublicKey } from '../../utils/wallets/passkey-public-key.util';
import { teamWalletSaltNonce } from '../../utils/wallets/team-wallet-salt.util';
import {
	passkeyNotWalletCapable,
	signerNotOwner,
	walletNotFound,
} from '../../utils/wallets/wallet-error.util';
import { includesAddress } from '../../utils/wallets/wallet-recovery.util';
import {
	type PasskeySigner,
	storedSignerKey,
} from '../../utils/wallets/wallet-relay-call.util';
import { SettlementAttributionService } from '../events/settlement-attribution.service';
import { SanctionsSubjectService } from '../sanctions/sanctions-subject.service';
import { SafeWalletChainService } from './safe-wallet-chain.service';
import { TeamWalletCustodyCheckService } from './team-wallet-custody-check.service';

const SAFE_OWNERS_SENTINEL: Address =
	'0x0000000000000000000000000000000000000001';

export interface TeamWalletSigners {
	memberSigners: Address[];
	activeMemberSigners: Address[];
}

function ownerChangeInvalid(message: string): ConflictException {
	return new ConflictException({
		code: TeamWalletErrorCode.OWNER_CHANGE_INVALID,
		message,
	});
}

function syncedStatus(
	owner: TeamWalletOwner,
	onChain: boolean
): TeamWalletOwnerStatus {
	switch (owner.status) {
		case TeamWalletOwnerStatus.PENDING_ADD:
			return onChain ? TeamWalletOwnerStatus.ACTIVE : owner.status;
		case TeamWalletOwnerStatus.ACTIVE:
		case TeamWalletOwnerStatus.PENDING_REMOVAL:
			return onChain ? owner.status : TeamWalletOwnerStatus.REMOVED;
		case TeamWalletOwnerStatus.REMOVED:
			return onChain ? TeamWalletOwnerStatus.PENDING_REMOVAL : owner.status;
	}
}

@Injectable()
export class TeamWalletService {
	private readonly logger = new Logger(TeamWalletService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly chain: SafeWalletChainService,
		private readonly config: TypedConfigService,
		private readonly attribution: SettlementAttributionService,
		private readonly custody: TeamWalletCustodyCheckService,
		private readonly sanctionsSubjects: SanctionsSubjectService
	) {}

	find(organizationId: string): Promise<TeamWallet | null> {
		return this.entityManager.fork().findOne(TeamWallet, { organizationId });
	}

	async findOrFail(organizationId: string): Promise<TeamWallet> {
		const wallet = await this.find(organizationId);
		if (!wallet) throw walletNotFound();
		return wallet;
	}

	owners(teamWalletId: string): Promise<TeamWalletOwner[]> {
		return this.entityManager
			.fork()
			.find(
				TeamWalletOwner,
				{ teamWalletId },
				{ orderBy: { createdAt: QueryOrder.ASC } }
			);
	}

	async signers(teamWalletId: string): Promise<TeamWalletSigners> {
		const owners = await this.owners(teamWalletId);
		return {
			memberSigners: owners.map(({ signerAddress }) => signerAddress),
			activeMemberSigners: owners
				.filter(
					({ status, passkeyId }) =>
						status === TeamWalletOwnerStatus.ACTIVE && passkeyId !== null
				)
				.map(({ signerAddress }) => signerAddress),
		};
	}

	@OnEvent(OrganizationEvents.CREATED)
	async handleOrganizationCreated(
		event: OrganizationCreatedEvent
	): Promise<void> {
		try {
			await this.ensure(event.organizationId, event.userId);
		} catch (error) {
			this.logger.warn(
				`Organization ${event.organizationId} was created without a team wallet; a team admin creates it from the dashboard: ${errorMessage(error)}`
			);
		}
	}

	async ensure(organizationId: string, userId: string): Promise<TeamWallet> {
		const found = await this.find(organizationId);
		const wallet = found ?? (await this.create(organizationId, userId));
		if (!found) {
			await this.sanctionsSubjects.observe({
				kind: SanctionsSubjectKind.TEAM_SAFE,
				reference: wallet.safeAddress.toLowerCase(),
				organizationId,
				side: SanctionsCaseSide.CUSTOMER,
				address: wallet.safeAddress,
			});
		}
		await this.custody.verify(wallet);
		return wallet;
	}

	private async create(
		organizationId: string,
		userId: string
	): Promise<TeamWallet> {
		const manager = this.entityManager.fork();
		const passkey = await this.firstWalletPasskey(manager, userId);
		const signer = await this.signer(passkey);
		const saltNonce = teamWalletSaltNonce(organizationId);
		const safeAddress = await this.chain.safeAddress(signer.address, saltNonce);
		const deployed = await this.chain.deployed(safeAddress);
		try {
			return await manager.transactional(async (transaction) => {
				const wallet = transaction.create(TeamWallet, {
					organizationId,
					chainId: this.config.get('settlement.chainId'),
					saltNonce: saltNonce.toString(),
					initialOwnerAddress: signer.address,
					safeAddress,
					deployedAt: deployed ? await databaseNow(transaction) : null,
					recoveryStatus: RecoveryStatus.NONE,
					recoveryOwnerAddress: null,
					recoveryOwnerKind: null,
					createdByUserId: userId,
				});
				await transaction.flush();
				transaction.create(TeamWalletOwner, {
					teamWalletId: wallet.id,
					userId,
					passkeyId: passkey.id,
					signerAddress: signer.address,
					...storedSignerKey(signer),
					status: TeamWalletOwnerStatus.ACTIVE,
					requestedByUserId: userId,
				});
				await transaction.flush();
				await this.attribution.attributeTeamWallet(
					transaction,
					organizationId,
					safeAddress
				);
				return wallet;
			});
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			return this.findOrFail(organizationId);
		}
	}

	async requestOwner(
		organizationId: string,
		userId: string,
		passkeyId: string | undefined
	): Promise<TeamWalletOwner> {
		const wallet = await this.findOrFail(organizationId);
		const manager = this.entityManager.fork();
		const passkey = passkeyId
			? await this.passkeyOf(manager, userId, passkeyId)
			: await this.firstWalletPasskey(manager, userId);
		const signer = await this.signer(passkey);
		const existing = await manager.findOne(TeamWalletOwner, {
			teamWalletId: wallet.id,
			signerAddress: signer.address,
		});
		if (existing && existing.userId !== userId) {
			throw ownerChangeInvalid('This key belongs to another team member');
		}
		if (existing && existing.status !== TeamWalletOwnerStatus.REMOVED) {
			return existing;
		}
		const requested = {
			userId,
			passkeyId: passkey.id,
			status: TeamWalletOwnerStatus.PENDING_ADD,
			requestedByUserId: userId,
		};
		const owner = existing
			? manager.assign(existing, requested)
			: manager.create(TeamWalletOwner, {
					teamWalletId: wallet.id,
					signerAddress: signer.address,
					...storedSignerKey(signer),
					...requested,
				});
		try {
			await manager.flush();
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			throw ownerChangeInvalid(
				'This key was just requested; reload the wallet'
			);
		}
		return owner;
	}

	async memberOwner(
		wallet: TeamWallet,
		userId: string,
		passkeyId: string | undefined
	): Promise<TeamWalletOwner> {
		const owners = await this.entityManager.fork().find(
			TeamWalletOwner,
			{
				teamWalletId: wallet.id,
				userId,
				status: TeamWalletOwnerStatus.ACTIVE,
				passkeyId: passkeyId ?? { $ne: null },
			},
			{ orderBy: { createdAt: QueryOrder.ASC } }
		);
		const [owner] = owners;
		if (!owner) {
			throw signerNotOwner(
				passkeyId
					? 'This passkey is not an active key of the team wallet'
					: 'You have no active key on the team wallet; request one and ask a team admin to approve it'
			);
		}
		return owner;
	}

	async ownerChangeCall(
		wallet: TeamWallet,
		ownerId: string
	): Promise<SafeCall> {
		const owner = await this.entityManager
			.fork()
			.findOne(TeamWalletOwner, { id: ownerId, teamWalletId: wallet.id });
		if (!owner) {
			throw new NotFoundException({
				code: TeamWalletErrorCode.OWNER_NOT_FOUND,
				message: 'The team wallet has no key with this id',
			});
		}
		switch (owner.status) {
			case TeamWalletOwnerStatus.PENDING_ADD:
				return addOwnerCall(wallet.safeAddress, owner.signerAddress);
			case TeamWalletOwnerStatus.ACTIVE:
			case TeamWalletOwnerStatus.PENDING_REMOVAL:
				return this.removeOwnerCall(wallet, owner.signerAddress);
			case TeamWalletOwnerStatus.REMOVED:
				throw ownerChangeInvalid('This key was already removed');
		}
	}

	private async removeOwnerCall(
		wallet: TeamWallet,
		owner: Address
	): Promise<SafeCall> {
		const { owners, safeDeployed } = await this.chain.state(
			wallet.safeAddress,
			wallet.initialOwnerAddress,
			owner
		);
		const index = owners.findIndex((candidate) =>
			isAddressEqual(candidate, owner)
		);
		if (!safeDeployed || index < 0) {
			throw ownerChangeInvalid('This key does not own the team wallet');
		}
		return {
			to: wallet.safeAddress,
			value: 0n,
			data: encodeFunctionData({
				abi: safeL2Abi,
				functionName: 'removeOwner',
				args: [
					owners[index - 1] ?? SAFE_OWNERS_SENTINEL,
					owner,
					SAFE_OWNER_THRESHOLD,
				],
			}),
			operation: SafeOperation.CALL,
		};
	}

	async revokeMember(
		organizationId: string,
		userId: string | null
	): Promise<number> {
		return this.entityManager.fork().transactional(async (manager) => {
			const wallet = await manager.findOne(
				TeamWallet,
				{ organizationId },
				{ fields: ['id'] }
			);
			if (!wallet) return 0;
			const owners = await manager.find(TeamWalletOwner, {
				teamWalletId: wallet.id,
				userId,
				status: {
					$in: [
						TeamWalletOwnerStatus.PENDING_ADD,
						TeamWalletOwnerStatus.ACTIVE,
					],
				},
			});
			for (const owner of owners) {
				owner.status =
					owner.status === TeamWalletOwnerStatus.ACTIVE
						? TeamWalletOwnerStatus.PENDING_REMOVAL
						: TeamWalletOwnerStatus.REMOVED;
			}
			return owners.length;
		});
	}

	async syncOwners(
		manager: EntityManager,
		teamWalletId: string,
		onChain: readonly Address[]
	): Promise<void> {
		const owners = await manager.find(TeamWalletOwner, { teamWalletId });
		for (const owner of owners) {
			owner.status = syncedStatus(
				owner,
				includesAddress(onChain, owner.signerAddress)
			);
		}
	}

	private async signer(passkey: Passkey): Promise<PasskeySigner> {
		const signer = await this.chain.passkeySigner(passkey);
		if (!signer) throw passkeyNotWalletCapable();
		return signer;
	}

	private async passkeyOf(
		manager: EntityManager,
		userId: string,
		passkeyId: string
	): Promise<Passkey> {
		const passkey = await manager.findOne(Passkey, {
			id: passkeyId,
			user: userId,
		});
		if (!passkey) {
			throw new NotFoundException({
				code: TeamWalletErrorCode.PASSKEY_NOT_FOUND,
				message: 'You have no passkey with this id',
			});
		}
		return passkey;
	}

	private async firstWalletPasskey(
		manager: EntityManager,
		userId: string
	): Promise<Passkey> {
		const passkeys = await manager.find(
			Passkey,
			{ user: userId },
			{ orderBy: { createdAt: QueryOrder.ASC } }
		);
		const passkey = passkeys.find(
			({ publicKey }) => storedPasskeyPublicKey(publicKey) !== null
		);
		if (!passkey) throw passkeyNotWalletCapable();
		return passkey;
	}
}
