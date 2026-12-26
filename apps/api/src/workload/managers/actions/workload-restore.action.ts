/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import { MachineService } from '../../../machine/services/machine.service';
import type { CustomerMachineParams } from '../../../machine/types/machine-scheduling.types';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { PriceEndReason } from '../../../marketplace/enums/price-end-reason.enum';
import { MachineUnavailableException } from '../../../placement/exceptions/machine-unavailable.exception';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { isPlacementRefusal } from '../../../placement/utils/placement-refusal.util';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { SnapshotService } from '../../../snapshot/services/snapshot.service';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { Workload } from '../../entities/workload.entity';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { WorkloadStartWaitService } from '../../services/lifecycle/workload-start-wait.service';
import {
	MachineReservationService,
	type ReservedMachine,
} from '../../services/reservation/machine-reservation.service';
import { WorkloadRuntimeSpecService } from '../../services/runtime/workload-runtime-spec.service';
import { DONT_SYNC_AGAIN, SyncState, WorkloadAction } from './workload.action';

const MISSING_BACKUP_REASON =
	'There is no usable machine and no completed backup to restore from';

@Injectable()
export class WorkloadRestoreAction extends WorkloadAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly workloadRepository: WorkloadRepository,
		private readonly machineReservations: MachineReservationService,
		private readonly snapshotService: SnapshotService,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService,
		private readonly startWaits: WorkloadStartWaitService
	) {
		super(machineService, workloadRepository);
	}

	async run(workload: Workload): Promise<SyncState> {
		if (
			workload.backupState !== BackupState.COMPLETED ||
			!workload.backupSnapshot
		) {
			await this.updateWorkloadState(workload, {
				state: WorkloadState.ERROR,
				errorReason: MISSING_BACKUP_REASON,
			});
			return DONT_SYNC_AGAIN;
		}

		const previousMachineId =
			workload.machineId ?? workload.prevMachineId ?? null;
		const parameters = workloadSchedulingParameters(workload);
		const moved =
			workload.placementKind === PlacementKind.PINNED &&
			workload.machineId !== null &&
			workload.machineId !== workload.pinnedMachineId;
		const baseSnapshotRef = await this.baseSnapshotRef(workload);

		try {
			await this.updateWorkloadState(
				workload,
				{ state: WorkloadState.RESTORING, prevMachineId: previousMachineId },
				{
					reserveMachine: (manager, coLockedMachineIds) =>
						this.reserveMachine(
							manager,
							parameters,
							baseSnapshotRef,
							coLockedMachineIds
						),
					runtimeIntent: (machineId) =>
						this.runtimeSpecs.backupIntent(
							workload,
							machineId,
							WorkloadLifecycle.STARTED
						),
					priceEndReason: moved ? PriceEndReason.MOVED : undefined,
				}
			);
		} catch (error) {
			if (isPlacementRefusal(error)) {
				await this.startWaits.withdraw(workload, {
					errorReason: errorMessage(error),
				});
				return DONT_SYNC_AGAIN;
			}
			if (
				error instanceof NoAvailableMachineError ||
				error instanceof MachineUnavailableException
			) {
				return DONT_SYNC_AGAIN;
			}
			throw error;
		}
		return DONT_SYNC_AGAIN;
	}

	private reserveMachine(
		manager: EntityManager,
		parameters: CustomerMachineParams,
		baseSnapshotRef: string | null,
		coLockedMachineIds: readonly string[]
	): Promise<ReservedMachine> {
		return this.machineReservations.reserve(
			manager,
			baseSnapshotRef
				? { ...parameters, snapshotRef: baseSnapshotRef }
				: parameters,
			coLockedMachineIds
		);
	}

	private async baseSnapshotRef(workload: Workload): Promise<string | null> {
		if (workload.sourceImage) {
			return workload.sourceImage;
		}
		if (!workload.snapshot) {
			return null;
		}
		try {
			const snapshot = await this.snapshotService.getSnapshotByName(
				workload.snapshot,
				workload.organizationId
			);
			return snapshot.ref ?? null;
		} catch (error) {
			if (error instanceof NotFoundException) {
				return null;
			}
			throw error;
		}
	}
}
