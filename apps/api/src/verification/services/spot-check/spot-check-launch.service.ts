/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { addDays } from '../../../common/utils/time.util';
import { ResourceShape } from '../../../common/values/resource-shape.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineCategory } from '../../../marketplace/enums/machine-category.enum';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { AutomaticPaymentsRequiredException } from '../../../settlement/exceptions/automatic-payments-required.exception';
import { placementRequestSchema } from '../../../workload/dto/placement.dto';
import { WorkloadMode } from '../../../workload/enums/workload-mode.enum';
import { WorkloadOwnerKind } from '../../../workload/enums/workload-owner-kind.enum';
import { WorkloadImageCreateService } from '../../../workload/services/lifecycle/workload-image-create.service';
import {
	SPOT_CHECK,
	SPOT_CHECK_ABORT,
	SPOT_CHECK_SHAPES,
	type SpotCheckAbort,
} from '../../constants/spot-check.constants';
import { MachineSpotCheck } from '../../entities/machine-spot-check.entity';
import { SpotCheckState } from '../../enums/spot-check-state.enum';
import { sampleCustomerPlacementShape } from '../../queries/spot-check-shape.query';
import type { BenchmarkShapeValues } from '../../types/benchmark.types';
import { abortedSpotCheck } from '../../utils/spot-check/spot-check-outcome.util';
import { SpotCheckCompletionService } from './spot-check-completion.service';
import { SpotCheckToolboxService } from './spot-check-toolbox.service';

function checkedCategory(
	{ gpuOffered }: Pick<Machine, 'gpuOffered'>,
	category: MachineCategory
): MachineCategory {
	if (gpuOffered) return MachineCategory.GPU;
	return category === MachineCategory.GPU ? MachineCategory.GENERAL : category;
}

@Injectable()
export class SpotCheckLaunchService {
	private readonly logger = new Logger(SpotCheckLaunchService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly toolbox: SpotCheckToolboxService,
		private readonly workloads: WorkloadImageCreateService,
		private readonly completion: SpotCheckCompletionService,
		private readonly config: TypedConfigService
	) {}

	async launchDue(now: Date): Promise<void> {
		const due = await this.entityManager.find(
			MachineSpotCheck,
			{ state: SpotCheckState.SCHEDULED, scheduledAt: { $lte: now } },
			{ orderBy: { scheduledAt: 'ASC' }, limit: SPOT_CHECK.BATCH_SIZE }
		);
		for (const check of due) {
			try {
				await this.launch(check, now);
			} catch (error) {
				this.logger.warn(`Spot check ${check.id} could not launch`, error);
				await this.completion.finish(
					check,
					abortedSpotCheck(
						error instanceof AutomaticPaymentsRequiredException
							? SPOT_CHECK_ABORT.AUTOMATIC_PAYMENTS_REQUIRED
							: SPOT_CHECK_ABORT.MACHINE_UNAVAILABLE
					)
				);
			}
		}
	}

	private async launch(check: MachineSpotCheck, now: Date): Promise<void> {
		const abort = (reason: SpotCheckAbort) =>
			this.completion.finish(check, abortedSpotCheck(reason));
		const organizationId =
			this.config.get('machines.spotCheck')?.organizationId;
		if (!organizationId) return abort(SPOT_CHECK_ABORT.ORGANIZATION_UNSET);
		if (!this.config.get('sandboxes.defaultImage')) {
			return abort(SPOT_CHECK_ABORT.SANDBOX_IMAGE_UNSET);
		}
		const credential = await this.toolbox.credential(
			this.entityManager,
			organizationId,
			now
		);
		if (!credential) return abort(SPOT_CHECK_ABORT.CREDENTIAL_MISSING);
		const machine = await this.entityManager.findOneOrFail(Machine, {
			id: check.machineId,
		});
		if (!machine.category) return abort(SPOT_CHECK_ABORT.BASELINE_MISSING);
		const shape = await this.sampleShape(
			machine,
			machine.category,
			organizationId,
			now
		);
		const claimed = await this.entityManager.transactional(async (manager) => {
			const claimedRows = await manager.nativeUpdate(
				MachineSpotCheck,
				{ id: check.id, state: SpotCheckState.SCHEDULED },
				{ state: SpotCheckState.RUNNING, startedAt: now }
			);
			if (claimedRows === 0) return false;
			const workload = await this.workloads.create({
				definition: {
					ownerKind: WorkloadOwnerKind.SPOT_CHECK,
					ownerId: check.id,
					organizationId,
					mode: WorkloadMode.STANDARD,
				},
				resources: {
					cpu: shape.cpu,
					memory: shape.memoryGib,
					disk: shape.diskGib,
					gpu: shape.gpu,
				},
				placement: placementRequestSchema.parse({
					kind: PlacementKind.PINNED,
					machineId: machine.id,
					interruptible: shape.gpu > 0 && machine.onDemandGpuCount === 0,
					allowContainerIsolation: true,
				}),
				manager,
				attributes: {},
			});
			await manager.nativeUpdate(
				MachineSpotCheck,
				{ id: check.id },
				{ workloadId: workload.id }
			);
			return true;
		});
		if (claimed) await this.entityManager.refresh(check);
	}

	private async sampleShape(
		machine: Machine,
		category: MachineCategory,
		spotCheckOrganizationId: string,
		now: Date
	): Promise<BenchmarkShapeValues> {
		const sampled = await sampleCustomerPlacementShape(
			this.entityManager,
			machine.id,
			addDays(now, -SPOT_CHECK.PRICE_LOOKBACK_DAYS),
			[machine.organizationId, spotCheckOrganizationId],
			machine.gpuOffered
		);
		return sampled
			? ResourceShape.fromColumns(sampled).toColumns()
			: SPOT_CHECK_SHAPES[checkedCategory(machine, category)].toColumns();
	}
}
