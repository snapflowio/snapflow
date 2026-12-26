/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DeploymentEnvironment } from '../../config/enums/deployment-environment.enum';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { AcceptableLegalAcceptanceKind } from '../../legal/constants/legal-acceptance.constants';
import { LegalAcceptanceService } from '../../legal/services/legal-acceptance.service';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { ListingVisibility } from '../../marketplace/enums/listing-visibility.enum';
import { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import { MachineListingService } from '../../marketplace/services/machine-listing.service';
import { PriceCardService } from '../../marketplace/services/price-card.service';
import { Member } from '../../organization/entities/member.entity';
import { SupplierAccount } from '../../settlement/entities/payouts/supplier-account.entity';
import { PayoutReadiness } from '../../settlement/enums/payouts/payout-readiness.enum';
import { currentHostKey } from '../../settlement/queries/host-keys.query';
import { PayoutReadinessService } from '../../settlement/services/payouts/payout-readiness.service';
import { PaymentWalletService } from '../../settlement/services/wallets/payment-wallet.service';
import { configuredPayouts } from '../../settlement/utils/escrow/escrow-identity.util';
import { UserService } from '../../user/services/user.service';
import { VerificationEvents } from '../../verification/constants/verification-events.constants';
import { BenchmarkPassedEvent } from '../../verification/events/benchmark-passed.event';
import { MachineTierService } from '../../verification/services/machine-tier.service';
import {
	DEVELOPMENT_HOST_RATES,
	DEVELOPMENT_PAYOUT_WALLET_ADDRESS,
	DEVELOPMENT_SUPPLIER_ACCOUNT,
	DEVELOPMENT_TIER_REASON,
} from '../constants/development-machine-seed.constants';

@Injectable()
export class DevelopmentMachineSeedService {
	private readonly logger = new Logger(DevelopmentMachineSeedService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly wallets: PaymentWalletService,
		private readonly payoutReadiness: PayoutReadinessService,
		private readonly config: TypedConfigService,
		private readonly users: UserService,
		private readonly priceCards: PriceCardService,
		private readonly listings: MachineListingService,
		private readonly tiers: MachineTierService,
		private readonly legalAcceptances: LegalAcceptanceService
	) {}

	@OnEvent(VerificationEvents.BENCHMARK_PASSED)
	async onBenchmarkPassed({ machineId }: BenchmarkPassedEvent): Promise<void> {
		if (
			this.config.get('deployment').name !== DeploymentEnvironment.DEVELOPMENT
		) {
			return;
		}
		try {
			const machine = await RequestContext.create(this.entityManager, () =>
				this.seed(machineId)
			);
			this.logListingState(machine);
		} catch (error) {
			this.logger.error(
				`Could not list development machine ${machineId}`,
				error
			);
		}
	}

	private logListingState({ id, tier, tierReasons }: Machine): void {
		if (tier === MachineTier.PRIVATE) {
			this.logger.warn(
				`Development machine ${id} is set up for listing but stays not listed and takes no work: ${tierReasons.join(', ')}`
			);
			return;
		}
		this.logger.log(
			`Development machine ${id} is listed and placeable at the ${tier} tier`
		);
	}

	private async seed(machineId: string): Promise<Machine> {
		const administrator = await this.users.findOldestAdministrator();
		if (!administrator) {
			throw new Error('No administrator exists to own the development listing');
		}
		const machine = await this.entityManager.findOneOrFail(Machine, {
			id: machineId,
		});
		await this.ensurePayoutWallet(machine.organizationId);
		await this.ensurePinnedPayout(machine);
		await this.ensurePriceCard(machine, administrator.id);
		await this.legalAcceptances.ensureCurrent(
			administrator.id,
			AcceptableLegalAcceptanceKind.HOST_TERMS,
			machine.organizationId
		);
		await this.ensurePublicListing(machine);
		return this.tiers.updateAdminTier(machine.id, {
			tierCap: null,
			reason: DEVELOPMENT_TIER_REASON,
		});
	}

	private async ensurePayoutWallet(organizationId: string): Promise<void> {
		if (
			(await this.payoutReadiness.forOrganization(organizationId)) !==
			PayoutReadiness.NOT_SET_UP
		) {
			return;
		}
		const linker = await this.entityManager.findOne(
			Member,
			{ organizationId },
			{ fields: ['userId'], orderBy: { createdAt: 'asc' } }
		);
		if (!linker) {
			throw new Error(
				`Organization ${organizationId} has no member to link the development payout wallet`
			);
		}
		await this.wallets.recordUnscreened(
			organizationId,
			linker.userId,
			DEVELOPMENT_PAYOUT_WALLET_ADDRESS
		);
	}

	private async ensurePinnedPayout(machine: Machine): Promise<void> {
		const hostAddress = await currentHostKey(this.entityManager, machine.id);
		if (!hostAddress) {
			throw new Error(
				`Development machine ${machine.id} has no host key to pin a payout address for`
			);
		}
		const identity = configuredPayouts(this.config);
		const account = await this.entityManager.findOne(SupplierAccount, {
			...identity,
			hostAddress,
		});
		if (account) {
			if (account.payoutAddress) return;
			this.entityManager.assign(account, {
				payoutAddress: DEVELOPMENT_PAYOUT_WALLET_ADDRESS,
			});
		} else {
			const { amountMicroUsd, syncedBlock } = DEVELOPMENT_SUPPLIER_ACCOUNT;
			this.entityManager.create(SupplierAccount, {
				...identity,
				hostAddress,
				hostOrganizationId: machine.organizationId,
				machineId: machine.id,
				lockedMicroUsd: amountMicroUsd,
				availableMicroUsd: amountMicroUsd,
				nextUnlockAt: null,
				postedTotalMicroUsd: amountMicroUsd,
				withdrawnTotalMicroUsd: amountMicroUsd,
				payoutAddress: DEVELOPMENT_PAYOUT_WALLET_ADDRESS,
				pendingPayoutAddress: null,
				pendingEffectiveAt: null,
				syncedBlock,
			});
		}
		await this.entityManager.flush();
	}

	private async ensurePriceCard(
		machine: Machine,
		administratorId: string
	): Promise<void> {
		const listing = await this.listing(machine.id);
		if (listing.currentPriceCardId !== null) return;
		await this.entityManager.transactional(async (manager) => {
			await this.priceCards.create(
				manager,
				machine.organizationId,
				machine.id,
				{
					vcpuHourMicroUsd: DEVELOPMENT_HOST_RATES.vcpuHourMicroUsd,
					memoryGibHourMicroUsd: DEVELOPMENT_HOST_RATES.memoryGibHourMicroUsd,
					gpuHourMicroUsd:
						machine.gpuCount > 0
							? DEVELOPMENT_HOST_RATES.gpuHourMicroUsd
							: undefined,
					diskGibMonthMicroUsd: DEVELOPMENT_HOST_RATES.diskGibMonthMicroUsd,
				},
				administratorId
			);
		});
	}

	private async ensurePublicListing(machine: Machine): Promise<void> {
		const listing = await this.listing(machine.id);
		if (listing.visibility === ListingVisibility.PUBLIC) return;
		await this.listings.update(
			machine.organizationId,
			machine.id,
			listing.version,
			{ visibility: ListingVisibility.PUBLIC }
		);
	}

	private listing(machineId: string): Promise<MachineListing> {
		return this.entityManager.findOneOrFail(
			MachineListing,
			{ machineId },
			{ refresh: true }
		);
	}
}
