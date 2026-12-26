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
import { ConflictException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LegalDocumentKind } from '@snapflow/legal';
import { formatStatementMonth } from '../../billing/utils/reporting/billing-statement.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { LegalAcceptanceKind } from '../../legal/enums/legal-acceptance-kind.enum';
import { latestOrganizationAcceptance } from '../../legal/queries/legal-acceptance.query';
import {
	coversVersion,
	currentLegalVersion,
} from '../../legal/utils/legal-version.util';
import { lockMachineForUpdate } from '../../machine/utils/machine-lock.util';
import { PINNED_PAYOUT_STATES } from '../../settlement/enums/payouts/machine-payout-state.enum';
import { hasOpenSanctionsCase } from '../../settlement/queries/sanctions/open-sanctions-case.query';
import { MachinePayoutStateService } from '../../settlement/services/payouts/machine-payout-state.service';
import {
	type ListingUpdatedEvent,
	MarketplaceEvents,
} from '../constants/marketplace-events.constants';
import type { UpdateMachineListingDto } from '../dto/host-machine.dto';
import { MachineListing } from '../entities/machine-listing.entity';
import { ListingVisibility } from '../enums/listing-visibility.enum';
import { MarketplaceErrorCode } from '../enums/marketplace-error-code.enum';
import { nextListedSince } from '../utils/listings/listing-offer.util';
import { trafficCapReached } from '../utils/listings/listing-traffic-cap.util';
import { listingTransitionError } from '../utils/listings/listing-transition.util';
import { MachineMarketplaceService } from './machine-marketplace.service';

const LISTING_TRANSITION_MESSAGES: Partial<
	Record<MarketplaceErrorCode, string>
> = {
	[MarketplaceErrorCode.PRICE_CARD_REQUIRED]:
		'Set a machine price before listing the machine',
	[MarketplaceErrorCode.PAYOUT_NOT_PINNED]:
		"Register the organization's payout wallet as the machine's payout address before listing the machine",
	[MarketplaceErrorCode.SANCTIONS_CASE_OPEN]:
		'The organization cannot list machines while its sanctions review is open',
	[MarketplaceErrorCode.HOST_TERMS_REQUIRED]:
		'Accept the current host terms before listing the machine',
	[MarketplaceErrorCode.MACHINE_RESTRICTED]:
		'A restricted machine cannot be listed',
};

function trafficCapReachedAt(listing: MachineListing, now: Date): Date | null {
	const { monthlyTrafficCapGb, trafficMonth, trafficBytes } = listing;
	const bytes =
		trafficMonth === formatStatementMonth(now) ? BigInt(trafficBytes ?? 0) : 0n;
	return trafficCapReached(monthlyTrafficCapGb, bytes)
		? (listing.trafficCapReachedAt ?? now)
		: null;
}

@Injectable()
export class MachineListingService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machines: MachineMarketplaceService,
		private readonly payoutStates: MachinePayoutStateService,
		private readonly events: EventEmitter2
	) {}

	async update(
		organizationId: string,
		machineId: string,
		expectedVersion: number,
		input: UpdateMachineListingDto
	): Promise<MachineListing> {
		const listing = await this.entityManager.transactional(async (manager) => {
			const machine = await this.machines.findOwned(
				manager,
				organizationId,
				machineId,
				LockMode.PESSIMISTIC_WRITE
			);
			const locked = await manager.findOneOrFail(
				MachineListing,
				{ machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (locked.version !== expectedVersion) {
				throw new ConflictException({
					code: MarketplaceErrorCode.VERSION_CONFLICT,
					message: 'The listing was changed by another request',
					currentVersion: locked.version,
				});
			}
			const [payoutState, sanctionsCaseOpen] = await Promise.all([
				this.payoutStates.forMachine(machine),
				hasOpenSanctionsCase(manager, organizationId),
			]);
			const error = listingTransitionError(input, {
				hasPriceCard: locked.currentPriceCardId !== null,
				payoutPinned: PINNED_PAYOUT_STATES.has(payoutState),
				sanctionsCaseOpen,
				hostTermsAccepted: coversVersion(
					(
						await latestOrganizationAcceptance(
							manager,
							organizationId,
							LegalAcceptanceKind.HOST_TERMS
						)
					)?.version,
					currentLegalVersion(LegalDocumentKind.HOST_TERMS, new Date())
				),
				restricted: machine.restrictedAt !== null,
			});
			if (error !== null) {
				throw new ConflictException({
					code: error,
					message:
						LISTING_TRANSITION_MESSAGES[error] ??
						'The machine cannot be listed',
				});
			}
			const now = await databaseNow(manager);
			locked.visibility = input.visibility;
			machine.listedSince = nextListedSince(machine, locked, now);
			if (input.interruptibleEnabled !== undefined) {
				locked.interruptibleEnabled = input.interruptibleEnabled;
			}
			if (input.monthlyTrafficCapGb !== undefined) {
				locked.monthlyTrafficCapGb = input.monthlyTrafficCapGb;
				locked.trafficCapReachedAt = trafficCapReachedAt(locked, now);
			}
			return locked;
		});
		await this.events.emitAsync(MarketplaceEvents.LISTING_UPDATED, {
			machineId,
		} satisfies ListingUpdatedEvent);
		return listing;
	}

	unlist(machineId: string): Promise<boolean> {
		return this.entityManager.transactional(async (manager) => {
			const machine = await lockMachineForUpdate(manager, machineId);
			const listing = await manager.findOne(
				MachineListing,
				{ machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!machine || listing?.visibility !== ListingVisibility.PUBLIC) {
				return false;
			}
			listing.visibility = ListingVisibility.PRIVATE;
			machine.listedSince = nextListedSince(
				machine,
				listing,
				await databaseNow(manager)
			);
			return true;
		});
	}
}
