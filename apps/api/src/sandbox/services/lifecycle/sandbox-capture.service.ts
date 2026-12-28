/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { CommonErrorCode } from '../../../common/enums/common-error-code.enum';
import { apiError } from '../../../common/utils/error/api-error.util';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { MachineJobDispatchService } from '../../../machine-job/services/machine-job-dispatch.service';
import { OrganizationService } from '../../../organization/services/organization.service';
import { lockOrganizationAdmission } from '../../../placement/utils/organization-admission.util';
import { SnapshotManagerRegistryService } from '../../../registry/services/snapshot-manager-registry.service';
import type { CreateSandboxSnapshotDto } from '../../../snapshot/dto/create-sandbox-snapshot.dto';
import { SnapshotRepository } from '../../../snapshot/repositories/snapshot.repository';
import { SnapshotQuotaService } from '../../../snapshot/services/snapshot-quota.service';
import { newCapturedSnapshot } from '../../../snapshot/utils/captured-snapshot.util';
import { persistUniquelyNamed } from '../../../snapshot/utils/unique-snapshot-name.util';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { WorkloadErrorCode } from '../../../workload/enums/workload-error-code.enum';
import { WorkloadPlacementErrorCode } from '../../../workload/enums/workload-placement-error-code.enum';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { StateChangeInProgressException } from '../../../workload/exceptions/state-change-in-progress.exception';
import { WorkloadRepository } from '../../../workload/repositories/workload.repository';
import { WorkloadBackupRequestService } from '../../../workload/services/backup/workload-backup-request.service';
import { isEphemeral } from '../../../workload/utils/runtime/ephemeral.util';
import { assertWorkloadCopyAllowed } from '../../../workload/utils/state/abuse-hold.util';
import type { Sandbox } from '../../entities/sandbox.entity';
import { SandboxService } from '../core/sandbox.service';

const BACKUP_IDLE_STATES: readonly BackupState[] = [
	BackupState.COMPLETED,
	BackupState.NONE,
	BackupState.ERROR,
];

@Injectable()
export class SandboxCaptureService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService,
		private readonly workloadRepository: WorkloadRepository,
		private readonly machineService: MachineService,
		private readonly machineJobDispatch: MachineJobDispatchService,
		private readonly organizations: OrganizationService,
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly snapshotQuota: SnapshotQuotaService,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly backupRequests: WorkloadBackupRequestService
	) {}

	async createBackup(
		sandboxIdOrName: string,
		organizationId: string
	): Promise<Sandbox> {
		const found = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		const sandbox = found.workload;

		if (isEphemeral(sandbox)) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.MODE_INVALID,
					'Ephemeral sandboxes cannot be backed up. Use a standard sandbox to keep backups.'
				)
			);
		}
		if (
			sandbox.state !== WorkloadState.STARTED &&
			sandbox.state !== WorkloadState.STOPPED
		) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'A backup needs a started or stopped sandbox. Wait for the sandbox to start or stop, then try again.'
				)
			);
		}
		if (sandbox.pending) {
			throw new StateChangeInProgressException();
		}

		if (!BACKUP_IDLE_STATES.includes(sandbox.backupState)) {
			throw new BadRequestException(
				apiError(
					CommonErrorCode.OPERATION_IN_PROGRESS,
					'A backup of this sandbox is already running. Wait for it to finish.'
				)
			);
		}

		await this.backupRequests.setBackupPending(sandbox, {
			replaceCompleted: true,
		});

		return this.sandboxService.reload(found);
	}

	async createSnapshotFromSandbox(
		sandboxIdOrName: string,
		organizationId: string,
		dto: CreateSandboxSnapshotDto
	): Promise<Sandbox> {
		const found = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		const sandbox = found.workload;

		assertWorkloadCopyAllowed(sandbox);
		if (sandbox.state !== WorkloadState.STOPPED) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'The sandbox must be stopped to create a snapshot from it. Stop the sandbox, then try again.'
				)
			);
		}

		if (sandbox.pending) {
			throw new StateChangeInProgressException();
		}

		if (!sandbox.machineId) {
			throw new NotFoundException(
				apiError(
					WorkloadErrorCode.NOT_PLACED,
					`Sandbox ${sandbox.id} is not placed on a machine. Start the sandbox, then try again.`
				)
			);
		}

		const machine = await this.machineService.findOneOrFail(sandbox.machineId);
		if (machine.state !== MachineState.READY) {
			throw new BadRequestException(
				apiError(
					WorkloadPlacementErrorCode.MACHINE_UNAVAILABLE,
					'The machine of the sandbox is unavailable, so it cannot save a snapshot now. Try again when the machine is back online.'
				)
			);
		}

		await this.organizations.assertActive(organizationId);

		const registry = this.snapshotManagerRegistry.internal();

		await this.snapshotQuota.assertAllowed(organizationId, {
			cpu: sandbox.cpu,
			memory: sandbox.mem,
			disk: sandbox.disk,
			gpu: sandbox.gpu,
		});

		await persistUniquelyNamed(dto.name, () =>
			this.entityManager.transactional(
				async (manager) => {
					await lockOrganizationAdmission(
						manager,
						this.organizations,
						organizationId
					);
					const { snapshot, reference } = newCapturedSnapshot(
						manager,
						sandbox,
						dto.name,
						registry
					);
					await this.snapshotRepository.insert(snapshot);
					const capturing = await this.workloadRepository.updateWhere(
						sandbox.id,
						{
							updateData: { state: WorkloadState.SNAPSHOTTING, pending: true },
							whereCondition: { state: sandbox.state, pending: false },
						}
					);
					await this.machineJobDispatch.createSnapshotFromSandbox(
						machine,
						sandbox.id,
						reference,
						registry
					);
					return capturing;
				},
				{ propagation: TransactionPropagation.REQUIRED }
			)
		);
		return this.sandboxService.reload(found);
	}
}
