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
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineAssessment } from '../../../machine/entities/machine-assessment.entity';
import type { Settings } from '../../../settings/entities/settings.entity';
import { SettingsService } from '../../../settings/services/settings.service';
import {
	BillingAdmissionErrorCode,
	HostExposureScope,
} from '../../constants/billing-admission.constants';
import { FUNDING_POLICY } from '../../constants/funding.constants';
import { BillingBudget } from '../../entities/billing-budget.entity';
import { MachineTrustStage } from '../../enums/machine-trust-stage.enum';
import { BillingRestrictedException } from '../../exceptions/billing-restricted.exception';
import {
	monthSpend,
	unpostedHostExposures,
} from '../../queries/billing-admission.query';
import { blockingBudgetLimits } from '../../utils/billing-budget.util';
import { utcBillingMonth } from '../../utils/billing-period.util';
import { coverageMicroUsd } from '../../utils/funding/runway.util';
import {
	type BillingCapacityDecision,
	type BillingCapacityInput,
	billingRestriction,
	evaluateBillingCapacity,
} from '../../utils/placement/billing-capacity.util';
import { trustedAssessment } from '../../utils/placement/placement-admission.util';
import {
	BillingRunwayService,
	type OrganizationRunway,
} from '../billing-runway.service';

interface CapacityRequest {
	customerOrganizationId: string;
	machine: Machine;
	hostOrganizationId: string;
	assessment: MachineAssessment;
	hourlyGrossMicroUsd: MicroUsd;
	observedAt: Date;
}

interface AdmissionCandidate {
	machineId: string;
	hostOrganizationId: string;
	hourlyGrossMicroUsd: MicroUsd;
}

interface CandidateAdmissions<Candidate extends AdmissionCandidate> {
	admitted: Candidate[];
	restriction: BillingRestrictedException | null;
}

interface CandidateAdmission {
	customerOrganizationId: string;
	machine: Machine;
	hourlyGrossMicroUsd: MicroUsd;
}

type CustomerCapacity = Pick<
	BillingCapacityInput,
	| 'spendableMicroUsd'
	| 'fundingWalletReady'
	| 'monthSpendMicroUsd'
	| 'monthlyLimitMicroUsd'
> & { runway: OrganizationRunway };

type CeilingSettings = Pick<
	Settings,
	| 'exposureCeilingEstablishedCents'
	| 'exposureCeilingProbationaryCents'
	| 'exposureCeilingHostCents'
>;

interface CandidateExposure {
	machine: MicroUsd;
	host: MicroUsd;
}

interface CapacityEvaluation {
	capacity: BillingCapacityDecision;
	requiredMicroUsd: MicroUsd;
	machineCeiling: MicroUsd;
	hostCeiling: MicroUsd;
}

function machineExposureCeiling(
	settings: Pick<
		Settings,
		'exposureCeilingEstablishedCents' | 'exposureCeilingProbationaryCents'
	>,
	trustStage: string
): MicroUsd {
	return MicroUsd.fromCents(
		trustStage === MachineTrustStage.ESTABLISHED
			? settings.exposureCeilingEstablishedCents
			: settings.exposureCeilingProbationaryCents
	);
}

function restrictionOf(
	capacity: BillingCapacityDecision,
	requiredMicroUsd: MicroUsd
): BillingRestrictedException | null {
	const restriction = billingRestriction(capacity);
	return restriction === null
		? null
		: new BillingRestrictedException(restriction, {
				requiredMicroUsd,
				availableMicroUsd: capacity.availableMicroUsd,
			});
}

@Injectable()
export class PlacementBillingCapacityService {
	constructor(
		private readonly runway: BillingRunwayService,
		private readonly settings: SettingsService
	) {}

	async startRequirement(
		manager: EntityManager,
		organizationId: string,
		hourly: MicroUsd
	): Promise<MicroUsd> {
		return this.runway.startRequirement(
			await this.runway.runway(manager, organizationId),
			hourly
		);
	}

	async admissibleCandidates<Candidate extends AdmissionCandidate>(
		manager: EntityManager,
		customerOrganizationId: string,
		candidates: readonly Candidate[]
	): Promise<Candidate[]> {
		const { admitted } = await this.admit(
			manager,
			customerOrganizationId,
			candidates
		);
		return admitted;
	}

	async admit<Candidate extends AdmissionCandidate>(
		manager: EntityManager,
		customerOrganizationId: string,
		candidates: readonly Candidate[]
	): Promise<CandidateAdmissions<Candidate>> {
		if (candidates.length === 0) return { admitted: [], restriction: null };
		const observedAt = await databaseNow(manager);
		const settings = await this.settings.get();
		const machineIds = candidates.map(({ machineId }) => machineId);
		const customer = await this.customerCapacity(
			manager,
			customerOrganizationId,
			observedAt
		);
		const assessments = await manager.find(
			MachineAssessment,
			{ machineId: { $in: machineIds } },
			{ fields: ['machineId', 'trustStage'] }
		);
		const trustStages = new Map(
			assessments.map(({ machineId, trustStage }) => [machineId, trustStage])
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
		const admitted: Candidate[] = [];
		let restriction: BillingRestrictedException | null = null;
		for (const candidate of candidates) {
			const stage = trustStages.get(candidate.machineId);
			if (stage === undefined) continue;
			const { capacity, requiredMicroUsd } = this.evaluate(
				customer,
				settings,
				{
					machine: machineExposures.get(candidate.machineId) ?? MicroUsd.ZERO,
					host:
						hostExposures.get(candidate.hostOrganizationId) ?? MicroUsd.ZERO,
				},
				stage,
				candidate.hourlyGrossMicroUsd
			);
			if (capacity.allowed) {
				admitted.push(candidate);
			} else {
				restriction ??= restrictionOf(capacity, requiredMicroUsd);
			}
		}
		return {
			admitted,
			restriction: admitted.length > 0 ? null : restriction,
		};
	}

	async assertAdmissible(
		manager: EntityManager,
		admission: CandidateAdmission
	): Promise<void> {
		const { machine } = admission;
		await this.assertCapacity(manager, {
			customerOrganizationId: admission.customerOrganizationId,
			machine,
			hostOrganizationId: machine.organizationId,
			assessment: await trustedAssessment(
				manager,
				machine,
				admission.customerOrganizationId,
				LockMode.PESSIMISTIC_READ
			),
			hourlyGrossMicroUsd: admission.hourlyGrossMicroUsd,
			observedAt: await databaseNow(manager),
		});
	}

	async assertCapacity(
		manager: EntityManager,
		request: CapacityRequest
	): Promise<void> {
		const { machine, hostOrganizationId } = request;
		const settings = await this.settings.get();
		const customer = await this.customerCapacity(
			manager,
			request.customerOrganizationId,
			request.observedAt
		);
		const exposure = {
			machine:
				(
					await unpostedHostExposures(manager, HostExposureScope.MACHINE, [
						machine.id,
					])
				).get(machine.id) ?? MicroUsd.ZERO,
			host:
				(
					await unpostedHostExposures(manager, HostExposureScope.HOST, [
						hostOrganizationId,
					])
				).get(hostOrganizationId) ?? MicroUsd.ZERO,
		};
		const { capacity, requiredMicroUsd, machineCeiling, hostCeiling } =
			this.evaluate(
				customer,
				settings,
				exposure,
				request.assessment.trustStage,
				request.hourlyGrossMicroUsd
			);
		const restriction = restrictionOf(capacity, requiredMicroUsd);
		if (restriction) throw restriction;
		if (!capacity.machineExposureAllowed) {
			throw new ConflictException({
				code: BillingAdmissionErrorCode.MACHINE_EXPOSURE_LIMITED,
				machineId: machine.id,
				exposureMicroUsd: exposure.machine.toString(),
				ceilingMicroUsd: machineCeiling.toString(),
			});
		}
		if (!capacity.hostExposureAllowed) {
			throw new ConflictException({
				code: BillingAdmissionErrorCode.HOST_EXPOSURE_LIMITED,
				hostOrganizationId,
				exposureMicroUsd: exposure.host.toString(),
				ceilingMicroUsd: hostCeiling.toString(),
			});
		}
	}

	private evaluate(
		customer: CustomerCapacity,
		settings: CeilingSettings,
		exposure: CandidateExposure,
		trustStage: string,
		hourlyGrossMicroUsd: MicroUsd
	): CapacityEvaluation {
		const machineCeiling = machineExposureCeiling(settings, trustStage);
		const hostCeiling = MicroUsd.fromCents(settings.exposureCeilingHostCents);
		const requiredMicroUsd = this.runway.startRequirement(
			customer.runway,
			hourlyGrossMicroUsd
		);
		return {
			capacity: evaluateBillingCapacity({
				...customer,
				requiredMicroUsd,
				startingHourlyMicroUsd: hourlyGrossMicroUsd,
				exposureRequestedMicroUsd: exposureOf(hourlyGrossMicroUsd),
				machineExposureMicroUsd: exposure.machine,
				machineExposureLimitMicroUsd: machineCeiling,
				hostExposureMicroUsd: exposure.host,
				hostExposureLimitMicroUsd: hostCeiling,
			}),
			requiredMicroUsd,
			machineCeiling,
			hostCeiling,
		};
	}

	private async customerCapacity(
		manager: EntityManager,
		customerOrganizationId: string,
		observedAt: Date
	): Promise<CustomerCapacity> {
		const budget = await manager.findOne(BillingBudget, {
			organizationId: customerOrganizationId,
		});
		const runway = await this.runway.runway(manager, customerOrganizationId);
		const spend = await monthSpend(
			manager,
			customerOrganizationId,
			utcBillingMonth(observedAt).start
		);
		return {
			runway,
			spendableMicroUsd: runway.funding.spendableMicroUsd,
			fundingWalletReady: runway.funding.walletReady,
			monthSpendMicroUsd: spend,
			monthlyLimitMicroUsd: blockingBudgetLimits(budget).monthlyLimitMicroUsd,
		};
	}
}

function exposureOf(hourly: MicroUsd): MicroUsd {
	return coverageMicroUsd(hourly, FUNDING_POLICY.startCoverageSeconds);
}
