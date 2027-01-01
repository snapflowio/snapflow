/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { PlacementBillingCapacityService } from '../../../billing/services/placement/placement-billing-capacity.service';
import type {
	CustomerMachineParams,
	WorkloadRequirements,
} from '../../../machine/types/machine-scheduling.types';
import { admittedCpuClass } from '../../../machine/utils/cpu-class.util';
import { MachineUnavailableReason } from '../../../marketplace/enums/machine-unavailable-reason.enum';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { NO_PRICE_TERMS } from '../../../marketplace/utils/pricing/pricing.util';
import { OrganizationService } from '../../../organization/services/organization.service';
import { MachineAvailabilityService } from '../../../placement/services/machine-availability.service';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { PlacementQuoteService } from '../../../placement/services/placement-quote.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { SandboxSnapshotLookupService } from '../../../snapshot/services/sandbox-snapshot-lookup.service';
import { snapshotWorkloadShape } from '../../../snapshot/utils/snapshot-shape.util';
import { unplacedVolumeGiB } from '../../../volume/queries/unplaced-volume-size.query';
import { BUILD_WORKLOAD_DEFAULT_RESOURCES } from '../../constants/workload-build.constants';
import type { QuoteDto, QuoteRequestDto } from '../../dto/quote.dto';

import { WorkloadAdmissionService } from './workload-admission.service';

export type WorkloadQuoteInput = Omit<QuoteRequestDto, 'placement'> &
	Partial<Pick<QuoteRequestDto, 'placement'>> &
	Pick<WorkloadRequirements, 'workloadLifecycle'>;

@Injectable()
export class WorkloadQuoteService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly placements: WorkloadPlacementResolverService,
		private readonly snapshots: SandboxSnapshotLookupService,
		private readonly scheduling: MachineSchedulingService,
		private readonly capacity: PlacementBillingCapacityService,
		private readonly availability: MachineAvailabilityService,
		private readonly quotes: PlacementQuoteService,
		private readonly organizations: OrganizationService,
		private readonly admission: WorkloadAdmissionService
	) {}

	async quote(
		request: WorkloadQuoteInput,
		organizationId: string,
		callerAddress: string | undefined
	): Promise<QuoteDto> {
		await this.organizations.assertActive(organizationId);
		const params = await this.quoteParameters(
			organizationId,
			request,
			callerAddress
		);
		const manager = this.entityManager;
		const ranked = await this.scheduling.rank(params, manager);
		const {
			admitted: [best],
			restriction,
		} = await this.capacity.admit(manager, params, ranked);
		if (best) {
			return this.quotes.quoteCandidate(manager, params, best, ranked.length);
		}
		const [top] = ranked;
		if (restriction && top) {
			return this.quotes.quoteTerms(manager, params, top.terms, {
				eligibleMachineCount: ranked.length,
				machine: { machineId: top.machineId, priceCardId: top.priceCardId },
				billingRestriction: restriction.restriction,
			});
		}
		if (params.placement.kind === PlacementKind.PINNED) {
			const { machineId } = params.placement;
			const pinned = await this.availability.pinnedTerms(
				manager,
				machineId,
				params
			);
			return this.quotes.quoteTerms(
				manager,
				params,
				pinned.terms ?? NO_PRICE_TERMS,
				{
					eligibleMachineCount: ranked.length,
					machine: { machineId, priceCardId: pinned.priceCardId },
					unavailableReason: await this.availability.reason(
						manager,
						params,
						machineId
					),
				}
			);
		}
		return this.quotes.quoteTerms(manager, params, NO_PRICE_TERMS, {
			eligibleMachineCount: ranked.length,
			unavailableReason:
				ranked.length > 0
					? MachineUnavailableReason.EXPOSURE_LIMITED
					: MachineUnavailableReason.FULL,
		});
	}

	private async quoteParameters(
		organizationId: string,
		request: WorkloadQuoteInput,
		callerAddress: string | undefined
	): Promise<CustomerMachineParams> {
		const placement = await this.placements.resolvePlacement(
			organizationId,
			request.placement,
			callerAddress
		);
		const explicit =
			request.cpu !== undefined ||
			request.memory !== undefined ||
			request.disk !== undefined ||
			request.gpu !== undefined ||
			request.gpuType !== undefined;
		const volumeIds = await this.admission.resolveVolumeIds(
			organizationId,
			request.volumeIds ?? []
		);
		const newVolumeGiB = request.newVolumeGiB ?? 0;
		const base = {
			capabilities: request.capabilities,
			volumeIds,
			newVolumeGiB,
			transientDiskGiB:
				newVolumeGiB + (await unplacedVolumeGiB(this.entityManager, volumeIds)),
			customerOrganizationId: organizationId,
			placement: placement.request,
			workloadLifecycle: request.workloadLifecycle,
		};
		const whole = placement.wholeMachine;
		const cpuClass = (gpu: number) =>
			admittedCpuClass({
				cpuClass: request.cpuClass,
				gpu,
				wholeMachine: placement.request.wholeMachine,
			});
		if (explicit && request.snapshot === undefined) {
			return {
				...base,
				cpuClass: cpuClass(request.gpu ?? 0),
				cpu: request.cpu ?? BUILD_WORKLOAD_DEFAULT_RESOURCES.cpu,
				memoryGiB: request.memory ?? BUILD_WORKLOAD_DEFAULT_RESOURCES.memoryGiB,
				diskGiB: request.disk ?? BUILD_WORKLOAD_DEFAULT_RESOURCES.diskGiB,
				gpu: request.gpu ?? BUILD_WORKLOAD_DEFAULT_RESOURCES.gpu,
				gpuType: request.gpuType ?? null,
				...whole,
			};
		}
		const source = await this.snapshots.resolve(
			organizationId,
			request.snapshot
		);
		const shape = snapshotWorkloadShape(request, source.snapshot);
		return {
			...base,
			snapshotRef: source.ref,
			cpuClass: cpuClass(shape.gpu),
			cpu: shape.cpu,
			memoryGiB: shape.mem,
			diskGiB: shape.disk,
			gpu: shape.gpu,
			gpuType: shape.gpuType ?? null,
			...whole,
		};
	}
}
