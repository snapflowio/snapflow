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
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { MACHINE_ASSESSMENT_REASON } from '../../billing/constants/machine-trust.constants';
import {
	NULLS_LAST_QUERY_ORDERS,
	QUERY_ORDERS,
} from '../../common/constants/sort.constants';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';
import {
	addDays,
	millisecondsBetween,
	toIsoStringOrNull,
} from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { MachineCheck } from '../../machine/constants/machine-check.constants';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineAssessment } from '../../machine/entities/machine-assessment.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineCheckFailedEvent } from '../../machine/events/machine-check-failed.event';
import {
	type ListingUpdatedEvent,
	MarketplaceEvents,
} from '../../marketplace/constants/marketplace-events.constants';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { ListingVisibility } from '../../marketplace/enums/listing-visibility.enum';
import {
	machineUtilization,
	utilizationOf,
} from '../../marketplace/queries/machine-utilization.query';
import { MachineMarketplaceService } from '../../marketplace/services/machine-marketplace.service';
import { enqueueMachineCheckFailed } from '../../notification/utils/notice-outbox.util';
import { SettingsService } from '../../settings/services/settings.service';
import type { SettingsSnapshot } from '../../settings/types/settings.types';
import { PAYOUT_WALLET_USABLE } from '../../settlement/enums/payouts/payout-readiness.enum';
import { PayoutReadinessService } from '../../settlement/services/payouts/payout-readiness.service';
import { MACHINE_TIER_POLICY } from '../constants/machine-tier.constants';
import {
	type AdminListingDto,
	type AdminListingPageDto,
	type ListAdminListingsQueryDto,
	toAdminListingDto,
	type UpdateAdminMachineTierDto,
} from '../dto/admin-machine-tier.dto';
import {
	type MachineVerificationDto,
	toBenchmarkRequestAvailabilityDto,
	toMachineBenchmarkDto,
} from '../dto/machine-verification.dto';
import { MachineBenchmark } from '../entities/machine-benchmark.entity';
import { MachineFingerprintComponent } from '../entities/machine-fingerprint-component.entity';
import { MachineSpotCheck } from '../entities/machine-spot-check.entity';
import { AdminListingSortField } from '../enums/admin-listing-sort-field.enum';
import { BenchmarkState } from '../enums/benchmark-state.enum';
import { SpotCheckState } from '../enums/spot-check-state.enum';
import { adminListingFilter } from '../queries/admin-verification.query';
import { benchmarkStanding } from '../utils/benchmark/benchmark-integrity.util';
import { benchmarkCurrent } from '../utils/benchmark/benchmark-outcome.util';
import {
	diskMinimumMet,
	evaluateMachineTier,
	networkMinimumMet,
	networkVerifiedMet,
	type TierEvaluation,
	type TierEvaluationInput,
	tierCheckFailures,
} from '../utils/tier-evaluation.util';
import { MachineBenchmarkService } from './benchmark/machine-benchmark.service';

const SORT_PROPERTIES = {
	[AdminListingSortField.TIER]: 'tierRank',
	[AdminListingSortField.MEASURED_AT]: 'measuredAt',
} as const satisfies Record<AdminListingSortField, keyof Machine>;

interface TierFacts {
	input: TierEvaluationInput;
	latestBenchmark: MachineBenchmark | null;
	passedBenchmark: MachineBenchmark | null;
}

@Injectable()
export class MachineTierService {
	private readonly logger = new Logger(MachineTierService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machines: MachineMarketplaceService,
		private readonly settings: SettingsService,
		private readonly payoutReadiness: PayoutReadinessService,
		private readonly benchmarks: MachineBenchmarkService
	) {}

	@OnAsyncEvent({ event: MarketplaceEvents.LISTING_UPDATED })
	async handleListingUpdated({
		machineId,
	}: ListingUpdatedEvent): Promise<void> {
		await this.tryReevaluate(machineId, await this.settings.get());
	}

	async evaluateAll(): Promise<void> {
		const settings = await this.settings.get();
		const manager = this.entityManager.fork();
		for await (const { id } of keysetRows({
			limit: MACHINE_TIER_POLICY.BATCH_SIZE,
			load: (after: string | null, limit): Promise<Pick<Machine, 'id'>[]> =>
				manager.find(
					Machine,
					{
						state: { $ne: MachineState.DECOMMISSIONED },
						...(after ? { id: { $gt: after } } : {}),
					},
					{
						fields: ['id'],
						orderBy: { id: 'ASC' },
						limit,
						disableIdentityMap: true,
					}
				),
			keyOf: (machine) => machine.id,
		})) {
			await this.tryReevaluate(id, settings);
		}
	}

	async verification(
		organizationId: string,
		machineId: string
	): Promise<MachineVerificationDto> {
		const manager = this.entityManager.fork();
		const machine = await this.machines.findOwned(
			manager,
			organizationId,
			machineId
		);
		const settings = await this.settings.get();
		const [facts, benchmarkBlock] = await Promise.all([
			this.facts(manager, machine, settings, await databaseNow(manager)),
			this.benchmarks.block(manager, machine),
		]);
		return {
			tier: machine.tier,
			reasons: machine.tierReasons,
			checklist: {
				payoutWallet: facts.input.payoutWalletReady,
				benchmark:
					facts.input.benchmarkPassed &&
					facts.input.benchmarkCurrent &&
					facts.input.inventoryCurrent,
				fingerprintUnique: !facts.input.fingerprintConflict,
				hardwareIdentified: facts.input.hardwareIdentified,
				networkMinimum: facts.input.networkMinimumMet,
				diskMinimum: facts.input.diskMinimumMet,
				listedDays: facts.input.listedDays,
				uptimeBasisPoints: facts.input.uptimeBasisPoints,
				spotChecksPassed30d: facts.input.spotChecksPassed,
			},
			latestBenchmark: facts.latestBenchmark
				? toMachineBenchmarkDto(facts.latestBenchmark)
				: null,
			benchmarkExpiresAt: toIsoStringOrNull(facts.passedBenchmark?.validUntil),
			benchmarkRequest: toBenchmarkRequestAvailabilityDto(benchmarkBlock),
		};
	}

	async listAdmin(
		query: ListAdminListingsQueryDto
	): Promise<AdminListingPageDto> {
		const page = await findCursorPage(this.entityManager, Machine, {
			where: adminListingFilter(query),
			orderBy: {
				[SORT_PROPERTIES[query.sort]]: NULLS_LAST_QUERY_ORDERS[query.order],
				id: QUERY_ORDERS[query.order],
			},
			limit: query.limit,
			cursor: query.cursor,
		});
		return { ...page, items: await this.adminListings(page.items) };
	}

	async adminListings(
		machines: readonly Machine[]
	): Promise<AdminListingDto[]> {
		const utilization = await machineUtilization(
			this.entityManager,
			machines.map(({ id }) => id)
		);
		return machines.map((machine) =>
			toAdminListingDto(machine, utilizationOf(utilization, machine))
		);
	}

	async updateAdminTier(
		machineId: string,
		input: UpdateAdminMachineTierDto
	): Promise<Machine> {
		const settings = await this.settings.get();
		return this.entityManager.transactional(async (manager) => {
			const machine = await manager.findOneOrFail(
				Machine,
				{ id: machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const now = await databaseNow(manager);
			if (input.tierCap !== undefined) {
				machine.adminTierCap = input.tierCap;
				machine.adminTierCapReason =
					input.tierCap === null ? null : input.reason;
			}
			if (input.datacenterApproved !== undefined) {
				machine.datacenterApprovedAt = input.datacenterApproved
					? (machine.datacenterApprovedAt ?? now)
					: null;
			}
			await manager.flush();
			await this.apply(manager, machine, settings, now);
			return machine;
		});
	}

	private async tryReevaluate(
		machineId: string,
		settings: SettingsSnapshot
	): Promise<void> {
		try {
			await this.reevaluate(machineId, settings);
		} catch (error) {
			this.logger.error(
				`Failed to evaluate the tier of machine ${machineId}`,
				error
			);
		}
	}

	private reevaluate(
		machineId: string,
		settings: SettingsSnapshot
	): Promise<TierEvaluation> {
		return this.entityManager.fork().transactional(async (manager) => {
			const machine = await manager.findOneOrFail(
				Machine,
				{ id: machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			return this.apply(manager, machine, settings, await databaseNow(manager));
		});
	}

	private async apply(
		manager: EntityManager,
		machine: Machine,
		settings: SettingsSnapshot,
		now: Date
	): Promise<TierEvaluation> {
		const facts = await this.facts(manager, machine, settings, now);
		const evaluation = evaluateMachineTier(facts.input);
		const failures = tierCheckFailures(machine.tier, evaluation);
		if (machine.organizationId && failures.length > 0) {
			await enqueueMachineCheckFailed(
				manager,
				new MachineCheckFailedEvent(
					machine.organizationId,
					machine.id,
					MachineCheck.TIER,
					failures,
					now
				)
			);
		}
		if (
			evaluation.tier !== machine.tier ||
			evaluation.reasons.join() !== machine.tierReasons.join()
		) {
			await this.machines.setTier(
				manager,
				machine.id,
				evaluation.tier,
				evaluation.reasons
			);
		}
		return evaluation;
	}

	private async facts(
		manager: EntityManager,
		machine: Machine,
		settings: SettingsSnapshot,
		now: Date
	): Promise<TierFacts> {
		const windowStart = addDays(
			now,
			-MACHINE_TIER_POLICY.EVALUATION_WINDOW_DAYS
		);
		const [
			listing,
			payouts,
			latestBenchmark,
			latestVerdict,
			passedBenchmark,
			assessment,
			passed,
			failed,
			fingerprints,
		] = await Promise.all([
			manager.findOne(MachineListing, { machineId: machine.id }),
			this.payoutReadiness.forOrganization(machine.organizationId, manager),
			manager.findOne(
				MachineBenchmark,
				{ machineId: machine.id },
				{ orderBy: { issuedAt: 'DESC' } }
			),
			manager.findOne(
				MachineBenchmark,
				{
					machineId: machine.id,
					state: { $in: [BenchmarkState.PASSED, BenchmarkState.FAILED] },
				},
				{ orderBy: { issuedAt: 'DESC' } }
			),
			machine.latestBenchmarkId
				? manager.findOne(MachineBenchmark, { id: machine.latestBenchmarkId })
				: null,
			manager.findOne(MachineAssessment, { machineId: machine.id }),
			this.countSpotChecks(
				manager,
				machine.id,
				SpotCheckState.PASSED,
				windowStart
			),
			this.countSpotChecks(
				manager,
				machine.id,
				SpotCheckState.FAILED,
				windowStart
			),
			manager.count(MachineFingerprintComponent, { machineId: machine.id }),
		]);
		return {
			latestBenchmark,
			passedBenchmark,
			input: {
				listingPublic: listing?.visibility === ListingVisibility.PUBLIC,
				payoutWalletReady: PAYOUT_WALLET_USABLE.has(payouts),
				benchmarkPassed: benchmarkStanding(
					machine.latestBenchmarkId,
					latestVerdict
				),
				benchmarkCurrent: benchmarkCurrent(
					passedBenchmark?.validUntil ?? null,
					now
				),
				inventoryCurrent:
					machine.inventoryDigest !== null &&
					machine.inventoryDigest === machine.benchmarkedInventoryDigest,
				fingerprintConflict: machine.fingerprintConflict,
				hardwareIdentified: fingerprints > 0,
				networkMinimumMet: networkMinimumMet(machine, settings),
				networkVerifiedMet: networkVerifiedMet(machine),
				diskMinimumMet: diskMinimumMet(machine, settings),
				restricted: machine.restrictedAt !== null,
				isolationFailed:
					assessment?.qualificationReasons.includes(
						MACHINE_ASSESSMENT_REASON.ISOLATION_PROBE_FAILED
					) ?? false,
				listedDays: machine.listedSince
					? Math.floor(
							millisecondsBetween(machine.listedSince, now) /
								MILLISECONDS_PER_DAY
						)
					: 0,
				uptimeBasisPoints: assessment?.uptimeBasisPoints ?? 0,
				spotChecksPassed: passed,
				spotChecksFailed: failed,
				datacenterApproved: machine.datacenterApprovedAt !== null,
				adminTierCap: machine.adminTierCap,
			},
		};
	}

	private countSpotChecks(
		manager: EntityManager,
		machineId: string,
		state: SpotCheckState,
		since: Date
	): Promise<number> {
		return manager.count(MachineSpotCheck, {
			machineId,
			state,
			completedAt: { $gte: since },
		});
	}
}
