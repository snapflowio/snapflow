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
	Inject,
	Injectable,
	UnprocessableEntityException,
} from '@nestjs/common';
import {
	payoutsDomain,
	recoverPayoutAddressSigner,
	snapflowSupplierPayoutsAbi,
} from '@snapflow/contracts/payouts';
import {
	type Address,
	getAddress,
	isAddressEqual,
	type PublicClient,
} from 'viem';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { Machine } from '../../../machine/entities/machine.entity';
import { SETTLEMENT_WAKE_TOPIC } from '../../constants/payment-channel.constants';
import {
	PAYOUT_REGISTRATION_FAILURE,
	PAYOUT_REGISTRATION_SIGNATURE_SECONDS,
	PayoutRegistrationErrorCode,
} from '../../constants/payout-registration.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import {
	type HostPayoutRegistrationDto,
	type RegisterPayoutAddressDto,
	toHostPayoutRegistrationDto,
} from '../../dto/payouts/host-payout-registration.dto';
import { HostPayoutRegistration } from '../../entities/payouts/host-payout-registration.entity';
import type { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { HostPayoutRegistrationStatus } from '../../enums/payouts/host-payout-registration-status.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import { currentHostKey } from '../../queries/host-keys.query';
import { readyPayoutWallet } from '../../queries/payouts/payout-wallet.query';
import {
	callRevertReason,
	isDefinitiveRevert,
} from '../../utils/chain-error.util';
import { chainTimestamp } from '../../utils/escrow/escrow-event-record.util';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import {
	payoutAddressOf,
	payoutRegistrationCalldata,
} from '../../utils/payouts/payout-registration-call.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { SanctionsPayoutGuardService } from '../sanctions/sanctions-payout-guard.service';
import { SupplierAccountService } from './supplier-account.service';

export type PayoutRegistrationSimulation =
	| { gas: bigint; failure: null }
	| { gas: null; failure: string };

type RegistrationFields = Omit<
	HostPayoutRegistration,
	'id' | 'createdAt' | 'updatedAt'
>;

@Injectable()
export class HostPayoutRegistrationService {
	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly suppliers: SupplierAccountService,
		private readonly chainClock: ChainClockService,
		private readonly wakes: ControlWakeService,
		private readonly payoutGuard: SanctionsPayoutGuardService
	) {}

	async register(
		machine: Pick<Machine, 'id' | 'organizationId'>,
		input: RegisterPayoutAddressDto
	): Promise<HostPayoutRegistrationDto> {
		const manager = this.entityManager.fork();
		const host = await currentHostKey(manager, machine.id);
		if (!host) {
			throw new ConflictException({
				code: PayoutRegistrationErrorCode.HOST_KEY_REQUIRED,
				message: 'The machine has not enrolled a host key',
			});
		}
		const payout = await this.payoutWallet(
			manager,
			machine,
			input.payoutAddress
		);
		if (await this.payoutGuard.pinRefused(machine.organizationId, payout)) {
			throw new ForbiddenException({
				code: PayoutRegistrationErrorCode.PAYOUT_SANCTIONED,
				message:
					'This payout address cannot be used. Snapflow is required by law to refuse it. You can contact us to correct an error.',
			});
		}
		const deadline = await this.checkedDeadline(input.deadline);
		const fields: RegistrationFields = {
			...configuredPayouts(this.config),
			machineId: machine.id,
			hostAddress: host,
			payoutAddress: payout,
			nonce: input.nonce,
			deadline,
			signature: input.signature,
			status: HostPayoutRegistrationStatus.QUEUED,
			transactionId: null,
			error: null,
			settledAt: null,
		};
		await this.assertSigned(fields);
		await this.assertRegistrable(fields);
		return toHostPayoutRegistrationDto(await this.queue(manager, fields));
	}

	async simulate(
		registration: Pick<
			HostPayoutRegistration,
			'hostAddress' | 'payoutAddress' | 'nonce' | 'deadline' | 'signature'
		>
	): Promise<PayoutRegistrationSimulation> {
		try {
			const gas = await this.client.estimateGas({
				account: this.config.get('settlement.relayerAddress'),
				to: this.config.get('settlement.supplierPayoutsAddress'),
				data: payoutRegistrationCalldata(registration, registration.signature),
			});
			return { gas, failure: null };
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			return {
				gas: null,
				failure: callRevertReason(error, snapflowSupplierPayoutsAbi),
			};
		}
	}

	async settle(
		manager: EntityManager,
		transaction: SettlementTransaction
	): Promise<void> {
		const registration = await manager.findOne(HostPayoutRegistration, {
			transactionId: transaction.id,
		});
		if (!registration) return;
		switch (transaction.status) {
			case SettlementTransactionStatus.SUCCEEDED:
				return this.conclude(manager, registration, {
					status: HostPayoutRegistrationStatus.SUCCEEDED,
					error: null,
				});
			case SettlementTransactionStatus.DROPPED:
				manager.assign(registration, {
					status: HostPayoutRegistrationStatus.QUEUED,
					transactionId: null,
					error: PAYOUT_REGISTRATION_FAILURE.DROPPED,
				});
				return;
			default:
				return this.conclude(manager, registration, {
					status: HostPayoutRegistrationStatus.FAILED,
					error: transaction.status,
				});
		}
	}

	async fail(
		manager: EntityManager,
		registrationId: string,
		reason: string
	): Promise<void> {
		const registration = await manager.findOne(
			HostPayoutRegistration,
			{ id: registrationId, status: HostPayoutRegistrationStatus.QUEUED },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!registration) return;
		await this.conclude(manager, registration, {
			status: HostPayoutRegistrationStatus.FAILED,
			error: reason,
		});
	}

	private async payoutWallet(
		manager: EntityManager,
		machine: Pick<Machine, 'organizationId'>,
		requested: Address
	): Promise<Address> {
		const wallet = await readyPayoutWallet(manager, machine.organizationId);
		if (!wallet) {
			throw new ConflictException({
				code: PayoutRegistrationErrorCode.PAYOUT_WALLET_REQUIRED,
				message:
					'The organization has no sanctions-screened payout wallet to register',
			});
		}
		if (!isAddressEqual(wallet, requested)) {
			throw new ConflictException({
				code: PayoutRegistrationErrorCode.PAYOUT_NOT_WALLET,
				message:
					"Only the organization's payout wallet can be registered as the payout address",
				payoutWalletAddress: wallet,
			});
		}
		return getAddress(wallet);
	}

	private async checkedDeadline(deadline: string): Promise<Date> {
		const at = chainTimestamp(BigInt(deadline));
		const now = await this.chainClock.now();
		if (
			at <=
				addSeconds(
					now,
					PAYOUT_REGISTRATION_SIGNATURE_SECONDS.MINIMUM_REMAINING
				) ||
			at >
				addSeconds(now, PAYOUT_REGISTRATION_SIGNATURE_SECONDS.MAXIMUM_LIFETIME)
		) {
			throw new UnprocessableEntityException({
				code: PayoutRegistrationErrorCode.DEADLINE_INVALID,
				message: `The deadline must lie between ${PAYOUT_REGISTRATION_SIGNATURE_SECONDS.MINIMUM_REMAINING} and ${PAYOUT_REGISTRATION_SIGNATURE_SECONDS.MAXIMUM_LIFETIME} seconds from now`,
			});
		}
		return at;
	}

	private async assertSigned(fields: RegistrationFields): Promise<void> {
		const payouts = configuredPayouts(this.config);
		const signer = await recoverPayoutAddressSigner(
			payoutsDomain(payouts.chainId, payouts.contractAddress),
			payoutAddressOf(fields),
			fields.signature
		).catch(() => null);
		if (!signer || !isAddressEqual(signer, fields.hostAddress)) {
			throw new UnprocessableEntityException({
				code: PayoutRegistrationErrorCode.SIGNATURE_INVALID,
				message: "The signature is not the host key's PayoutAddress",
			});
		}
	}

	private async assertRegistrable(fields: RegistrationFields): Promise<void> {
		const [nonce, pin] = await Promise.all([
			this.suppliers.nonce(fields.hostAddress),
			this.suppliers.payoutPin(fields.hostAddress),
		]);
		if (nonce !== BigInt(fields.nonce)) {
			throw new ConflictException({
				code: PayoutRegistrationErrorCode.NONCE_STALE,
				message: `The host key's payout nonce is ${nonce}`,
				nonce: nonce.toString(),
			});
		}
		if (
			isAddressEqual(pin.current, fields.payoutAddress) &&
			pin.effectiveAt === 0n
		) {
			throw new ConflictException({
				code: PayoutRegistrationErrorCode.PAYOUT_ALREADY_PINNED,
				message:
					'The payouts contract already pays the host key to this payout address',
			});
		}
		const simulation = await this.simulate(fields);
		if (simulation.failure !== null) {
			throw new UnprocessableEntityException({
				code: PayoutRegistrationErrorCode.SIMULATION_FAILED,
				message: `The payouts contract would refuse the registration: ${simulation.failure}`,
				reason: simulation.failure,
			});
		}
	}

	private async queue(
		manager: EntityManager,
		fields: RegistrationFields
	): Promise<HostPayoutRegistration> {
		try {
			return await manager.transactional(async (transaction) => {
				const registration = transaction.create(HostPayoutRegistration, fields);
				await transaction.flush();
				this.wakes.notifyAfterCommit(transaction, SETTLEMENT_WAKE_TOPIC, [
					fields.machineId,
				]);
				return registration;
			});
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			throw new ConflictException({
				code: PayoutRegistrationErrorCode.REGISTRATION_IN_FLIGHT,
				message:
					'A payout registration of this host key is still waiting to land',
			});
		}
	}

	private async conclude(
		manager: EntityManager,
		registration: HostPayoutRegistration,
		outcome: Pick<HostPayoutRegistration, 'status' | 'error'>
	): Promise<void> {
		manager.assign(registration, {
			...outcome,
			settledAt: await databaseNow(manager),
		});
		this.wakes.notifyAfterCommit(manager, SETTLEMENT_WAKE_TOPIC, [
			registration.machineId,
		]);
	}
}
