/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException, Injectable } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { OrganizationStorageCapService } from '../../../organization/services/organization-storage-cap.service';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';
import { WorkloadPlacementErrorCode } from '../../enums/workload-placement-error-code.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadArchivedEvent } from '../../events/workload-archived.event';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { isEphemeral } from '../../utils/runtime/ephemeral.util';
import { assertWorkloadNotErrored } from '../../utils/state/workload-lifecycle-assertions.util';

@Injectable()
export class WorkloadArchiveService {
	constructor(
		private readonly workloadRepository: WorkloadRepository,
		private readonly storageCap: OrganizationStorageCapService,
		private readonly machines: MachineService,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	async archive(workload: Workload): Promise<Workload> {
		assertWorkloadNotErrored(workload);

		if (String(workload.state) !== String(workload.desiredState)) {
			throw new StateChangeInProgressException();
		}

		if (workload.state !== WorkloadState.STOPPED) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'Only a stopped sandbox can be archived. Stop the sandbox, then archive it.'
				)
			);
		}

		if (workload.pending) {
			throw new StateChangeInProgressException();
		}

		if (isEphemeral(workload)) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.MODE_INVALID,
					'Ephemeral sandboxes cannot be archived. Delete the sandbox instead.'
				)
			);
		}

		await this.assertArchiveBackupReachable(workload);
		await this.storageCap.assertAvailable(workload.organizationId);

		const updatedWorkload = await this.workloadRepository.updateWhere(
			workload.id,
			{
				updateData: {
					state: WorkloadState.ARCHIVING,
					desiredState: WorkloadDesiredState.ARCHIVED,
					fundsStoppedAt: null,
				},
				whereCondition: { pending: false, state: WorkloadState.STOPPED },
			}
		);

		this.committedEvents.publish(
			WorkloadEvents.ARCHIVED,
			new WorkloadArchivedEvent(updatedWorkload)
		);
		return updatedWorkload;
	}

	private async assertArchiveBackupReachable(
		workload: Workload
	): Promise<void> {
		if (workload.backupState === BackupState.COMPLETED) return;
		const machine = workload.machineId
			? await this.machines.findOne(workload.machineId)
			: null;
		if (machine?.state === MachineState.READY) return;
		throw new BadRequestException(
			apiError(
				WorkloadPlacementErrorCode.MACHINE_UNAVAILABLE,
				'The machine of the sandbox is unavailable, so it cannot back up the sandbox for archiving. Try again when the machine is back online.'
			)
		);
	}
}
