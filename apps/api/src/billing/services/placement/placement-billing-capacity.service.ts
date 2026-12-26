/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { ResourceShapeFields } from '../../../common/values/resource-shape.value';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineAssessment } from '../../../machine/entities/machine-assessment.entity';
import type { CustomerMachineParams } from '../../../machine/types/machine-scheduling.types';
import type { PlacementPrice } from '../../../marketplace/entities/placement-price.entity';
import type { PriceTerms } from '../../../marketplace/types/pricing.types';
import { SettingsService } from '../../../settings/services/settings.service';
import type { Workload } from '../../../workload/entities/workload.entity';
import {
	BillingAdmissionErrorCode,
	HostExposureScope,
} from '../../constants/billing-admission.constants';
import { MACHINE_EXPOSURE_CEILING_CENTS } from '../../constants/machine-trust.constants';
import { BillingBudget } from '../../entities/billing-budget.entity';
import type { BillingRestrictedException } from '../../exceptions/billing-restricted.exception';
import { unpostedHostExposures } from '../../queries/billing-admission.query';
import { organizationMonthSpend } from '../../queries/organization-spend.query';
import { storedPriceTerms } from '../../queries/placement-price.query';
import {
	type GrowingVolume,
	unmeteredVolumeGiB,
	volumeGrowthMicroUsdPerHour,
} from '../../queries/volume-burn.query';
import { blockingBudgetLimits } from '../../utils/billing-budget.util';
import { utcBillingMonth } from '../../utils/billing-period.util';
import {
	type FundingChange,
	NO_FUNDING_CHANGE,
	startingChange,
} from '../../utils/funding/funding-change.util';
import { requiredFunding } from '../../utils/funding/funding-state.util';
import {
	type CustomerStanding,
	customerRestriction,
	machineExposureCeilingCents,
	withinCeiling,
} from '../../utils/placement/billing-capacity.util';
import { trustedAssessment } from '../../utils/placement/placement-admission.util';
import { priceShape } from '../../utils/placement-pricing.util';
import { FundingStateService } from '../funding-state.service';

interface PricedShape {
	terms: PriceTerms;
	shape: ResourceShapeFields;
}

interface ExposedCandidate {
	machineId: string;
	hostOrganizationId: string;
	hourlyGrossMicroUsd: MicroUsd;
}

type PricedCandidate = Omit<ExposedCandidate, 'hourlyGrossMicroUsd'> &
	PricedShape;

interface CandidateAdmissions<Candidate> {
	admitted: Candidate[];
	restriction: BillingRestrictedException | null;
}

interface MachineAdmission {
	customerOrganizationId: string;
	machine: Machine;
	change: FundingChange;
	assessmentLock: LockMode;
}

type StartingLoad = Pick<
	CustomerMachineParams,
	| 'customerOrganizationId'
	| 'ownerKind'
	| 'volumeIds'
	| 'newVolumeGiB'
	| 'replicas'
	| 'releasedWorkloadIds'
	| 'workloadId'
	| 'resident'
>;

@Injectable()
export class PlacementBillingCapacityService {
	constructor(
		private readonly funding: FundingStateService,
		private readonly settings: SettingsService
	) {}

	async assertFunded(
		manager: EntityManager,
		organizationId: string,
		change: FundingChange
	): Promise<void> {
		const restriction = await this.fundingRestriction(
			manager,
			organizationId,
			change
		);
		if (restriction) throw restriction;
	}

	async fundingRestriction(
		manager: EntityManager,
		organizationId: string,
		change: FundingChange
	): Promise<BillingRestrictedException | null> {
		return change.hourlyMicroUsd.isZero()
			? null
			: customerRestriction(
					await this.standing(manager, organizationId),
					change
				);
	}

	async requiredFunding(
		manager: EntityManager,
		load: StartingLoad,
		priced: PricedShape
	): Promise<MicroUsd> {
		const change = (await this.changes(manager, load))(priced);
		return change.hourlyMicroUsd.isZero()
			? MicroUsd.ZERO
			: requiredFunding(
					await this.funding.of(manager, load.customerOrganizationId),
					change
				);
	}

	async workloadChange(
		manager: EntityManager,
		workload: Pick<Workload, 'id' | 'ownerKind' | 'volumes'>,
		placementPrice: PlacementPrice
	): Promise<FundingChange> {
		return startingChange(await storedPriceTerms(manager, placementPrice), {
			shape: priceShape(placementPrice),
			ownerKind: workload.ownerKind,
			volumeGiB: await unmeteredVolumeGiB(
				manager,
				workload.volumes.map(({ volumeId }) => volumeId)
			),
			volumeFeeBasisPoints: (await this.settings.get()).platformFeeBasisPoints,
			releasedWorkloadIds: [workload.id],
		});
	}

	async assertVolumeFunded(
		manager: EntityManager,
		volume: GrowingVolume
	): Promise<void> {
		const growth = await volumeGrowthMicroUsdPerHour(
			manager,
			volume,
			(await this.settings.get()).platformFeeBasisPoints
		);
		if (!growth.isPositive()) return;
		await this.assertFunded(manager, volume.organizationId, {
			...NO_FUNDING_CHANGE,
			hourlyMicroUsd: growth,
			diskHourlyMicroUsd: growth,
		});
	}

	async admit<Candidate extends PricedCandidate>(
		manager: EntityManager,
		load: StartingLoad,
		candidates: readonly Candidate[]
	): Promise<CandidateAdmissions<Candidate>> {
		if (candidates.length === 0) return { admitted: [], restriction: null };
		const standing = await this.standing(manager, load.customerOrganizationId);
		const changeOf = await this.changes(manager, load);
		let restriction: BillingRestrictedException | null = null;
		const payable: (ExposedCandidate & { candidate: Candidate })[] = [];
		for (const candidate of candidates) {
			const change = changeOf(candidate);
			const refused = customerRestriction(standing, change);
			restriction ??= refused;
			if (refused) continue;
			payable.push({
				candidate,
				machineId: candidate.machineId,
				hostOrganizationId: candidate.hostOrganizationId,
				hourlyGrossMicroUsd: change.hourlyMicroUsd,
			});
		}
		const admitted = (await this.withinExposure(manager, payable)).map(
			({ candidate }) => candidate
		);
		return {
			admitted,
			restriction: admitted.length > 0 ? null : restriction,
		};
	}

	async withinExposure<Candidate extends ExposedCandidate>(
		manager: EntityManager,
		candidates: readonly Candidate[]
	): Promise<Candidate[]> {
		if (candidates.length === 0) return [];
		const machineIds = candidates.map(({ machineId }) => machineId);
		const trustStages = new Map(
			(
				await manager.find(
					MachineAssessment,
					{ machineId: { $in: machineIds } },
					{ fields: ['machineId', 'trustStage'] }
				)
			).map(({ machineId, trustStage }) => [machineId, trustStage])
		);
		const machineExposures = await unpostedHostExposures(
			manager,
			HostExposureScope.MACHINE,
			machineIds
		);
		const hostExposures = await unpostedHostExposures(
			manager,
			HostExposureScope.HOST,
			[...new Set(candidates.map((candidate) => candidate.hostOrganizationId))]
		);
		return candidates.filter((candidate) => {
			const stage = trustStages.get(candidate.machineId);
			return (
				stage !== undefined &&
				withinCeiling(
					machineExposures.get(candidate.machineId) ?? MicroUsd.ZERO,
					MicroUsd.fromCents(machineExposureCeilingCents(stage)),
					candidate.hourlyGrossMicroUsd
				) &&
				withinCeiling(
					hostExposures.get(candidate.hostOrganizationId) ?? MicroUsd.ZERO,
					MicroUsd.fromCents(MACHINE_EXPOSURE_CEILING_CENTS.HOST),
					candidate.hourlyGrossMicroUsd
				)
			);
		});
	}

	async assertCandidateAdmissible(
		manager: EntityManager,
		load: StartingLoad,
		machine: Machine,
		candidate: PricedShape
	): Promise<void> {
		await this.assertAdmissible(manager, {
			customerOrganizationId: load.customerOrganizationId,
			machine,
			change: (await this.changes(manager, load))(candidate),
			assessmentLock: LockMode.PESSIMISTIC_READ,
		});
	}

	async assertAdmissible(
		manager: EntityManager,
		{
			customerOrganizationId,
			machine,
			change,
			assessmentLock,
		}: MachineAdmission
	): Promise<void> {
		const { trustStage } = await trustedAssessment(
			manager,
			machine,
			assessmentLock
		);
		if (change.hourlyMicroUsd.isZero()) return;
		await this.assertFunded(manager, customerOrganizationId, change);
		await this.assertWithinCeiling(manager, {
			scope: HostExposureScope.MACHINE,
			reference: machine.id,
			ceiling: MicroUsd.fromCents(machineExposureCeilingCents(trustStage)),
			change,
		});
		await this.assertWithinCeiling(manager, {
			scope: HostExposureScope.HOST,
			reference: machine.organizationId,
			ceiling: MicroUsd.fromCents(MACHINE_EXPOSURE_CEILING_CENTS.HOST),
			change,
		});
	}

	private async assertWithinCeiling(
		manager: EntityManager,
		{
			scope,
			reference,
			ceiling,
			change,
		}: {
			scope: HostExposureScope;
			reference: string;
			ceiling: MicroUsd;
			change: FundingChange;
		}
	): Promise<void> {
		const exposure =
			(await unpostedHostExposures(manager, scope, [reference])).get(
				reference
			) ?? MicroUsd.ZERO;
		if (withinCeiling(exposure, ceiling, change.hourlyMicroUsd)) return;
		throw new ConflictException({
			...(scope === HostExposureScope.MACHINE
				? {
						code: BillingAdmissionErrorCode.MACHINE_EXPOSURE_LIMITED,
						machineId: reference,
					}
				: {
						code: BillingAdmissionErrorCode.HOST_EXPOSURE_LIMITED,
						hostOrganizationId: reference,
					}),
			exposureMicroUsd: exposure.toString(),
			ceilingMicroUsd: ceiling.toString(),
		});
	}

	private async changes(
		manager: EntityManager,
		{
			ownerKind,
			volumeIds = [],
			newVolumeGiB = 0,
			replicas,
			releasedWorkloadIds = [],
			workloadId,
			resident,
		}: StartingLoad
	): Promise<(priced: PricedShape) => FundingChange> {
		const load = {
			ownerKind,
			volumeGiB: newVolumeGiB + (await unmeteredVolumeGiB(manager, volumeIds)),
			volumeFeeBasisPoints: (await this.settings.get()).platformFeeBasisPoints,
			replicas,
			releasedWorkloadIds:
				workloadId && !resident
					? [...releasedWorkloadIds, workloadId]
					: releasedWorkloadIds,
		};
		return ({ terms, shape }) => startingChange(terms, { ...load, shape });
	}

	private async standing(
		manager: EntityManager,
		organizationId: string
	): Promise<CustomerStanding> {
		const budget = await manager.findOne(BillingBudget, { organizationId });
		return {
			state: await this.funding.of(manager, organizationId),
			monthSpendMicroUsd: await organizationMonthSpend(
				manager,
				organizationId,
				utcBillingMonth(await databaseNow(manager)).start
			),
			monthlyLimitMicroUsd: blockingBudgetLimits(budget).monthlyLimitMicroUsd,
		};
	}
}
