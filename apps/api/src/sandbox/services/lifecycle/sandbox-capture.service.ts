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
import { SnapshotManagerRegistryService } from '../../../docker-registry/services/snapshot-manager-registry.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobProjectionStatus } from '../../../machine-job/enums/job-projection-status.enum';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { MachineJobDispatchService } from '../../../machine-job/services/machine-job-dispatch.service';
import { OrganizationService } from '../../../organization/services/organization.service';
import { lockOrganizationAdmission } from '../../../placement/utils/organization-admission.util';
import { CreateSandboxSnapshotDto } from '../../../snapshot/dto/create-sandbox-snapshot.dto';
import { SnapshotRepository } from '../../../snapshot/repositories/snapshot.repository';
import { SnapshotQuotaService } from '../../../snapshot/services/snapshot-quota.service';
import { newCapturedSnapshot } from '../../../snapshot/utils/captured-snapshot.util';
import { persistUniquelyNamed } from '../../../snapshot/utils/unique-snapshot-name.util';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { MACHINE_UNAVAILABLE_GRACE_MILLISECONDS } from '../../constants/sandbox.constants';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';
import { SandboxPlacementErrorCode } from '../../enums/sandbox-placement-error-code.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { machineSilent } from '../../managers/actions/sandbox.action';
import { SandboxRepository } from '../../repositories/sandbox.repository';
import { isEphemeral } from '../../utils/runtime/ephemeral.util';
import { assertSandboxCopyAllowed } from '../../utils/state/abuse-hold.util';
import { SandboxBackupRequestService } from '../backup/sandbox-backup-request.service';
import { SandboxService } from '../sandbox/sandbox.service';

const BACKUP_IDLE_STATES: readonly BackupState[] = [
	BackupState.COMPLETED,
	BackupState.NONE,
	BackupState.ERROR,
];
const SILENT_MACHINE_CAPTURE_FAILURE =
	'The machine of the sandbox went offline before it saved the snapshot. Try again when the machine is back online.';

@Injectable()
export class SandboxCaptureService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService,
		private readonly sandboxRepository: SandboxRepository,
		private readonly machineService: MachineService,
		private readonly machineJobDispatch: MachineJobDispatchService,
		private readonly organizations: OrganizationService,
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly snapshotQuota: SnapshotQuotaService,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly backupRequests: SandboxBackupRequestService
	) {}

	async createBackup(
		sandboxIdOrName: string,
		organizationId: string
	): Promise<Sandbox> {
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);

		if (isEphemeral(sandbox)) {
			throw new BadRequestException(
				apiError(
					SandboxErrorCode.MODE_INVALID,
					'Ephemeral sandboxes cannot be backed up. Use a standard sandbox to keep backups.'
				)
			);
		}
		if (
			sandbox.state !== SandboxState.STARTED &&
			sandbox.state !== SandboxState.STOPPED
		) {
			throw new BadRequestException(
				apiError(
					SandboxErrorCode.STATE_INVALID,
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

		return this.entityManager.findOneOrFail(
			Sandbox,
			{ id: sandbox.id },
			{ refresh: true }
		);
	}

	async createSnapshotFromSandbox(
		sandboxIdOrName: string,
		organizationId: string,
		dto: CreateSandboxSnapshotDto
	): Promise<Sandbox> {
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);

		assertSandboxCopyAllowed(sandbox);
		if (sandbox.state !== SandboxState.STOPPED) {
			throw new BadRequestException(
				apiError(
					SandboxErrorCode.STATE_INVALID,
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
					SandboxErrorCode.NOT_PLACED,
					`Sandbox ${sandbox.id} is not placed on a machine. Start the sandbox, then try again.`
				)
			);
		}

		const machine = await this.machineService.findOneOrFail(sandbox.machineId);
		if (machine.state !== MachineState.READY) {
			throw new BadRequestException(
				apiError(
					SandboxPlacementErrorCode.MACHINE_UNAVAILABLE,
					'The machine of the sandbox is unavailable, so it cannot save a snapshot now. Try again when the machine is back online.'
				)
			);
		}

		await this.organizations.assertActive(organizationId);

		const registry = this.snapshotManagerRegistry.internal();

		await this.snapshotQuota.assertAllowed(
			organizationId,
			sandbox.sandboxClass,
			{
				cpu: sandbox.cpu,
				memory: sandbox.mem,
				disk: sandbox.disk,
				gpu: sandbox.gpu,
			}
		);

		return persistUniquelyNamed(dto.name, () =>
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
					const capturing = await this.sandboxRepository.updateWhere(
						sandbox.id,
						{
							updateData: { state: SandboxState.SNAPSHOTTING, pending: true },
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
	}

	async failCaptureOnSilentMachine(sandbox: Sandbox): Promise<void> {
		if (sandbox.state !== SandboxState.SNAPSHOTTING) return;
		const machine = sandbox.machineId
			? await this.machineService.findOne(sandbox.machineId)
			: null;
		if (
			machine?.state === MachineState.READY ||
			!machineSilent(machine, MACHINE_UNAVAILABLE_GRACE_MILLISECONDS)
		) {
			return;
		}
		const now = await databaseNow(this.entityManager);
		await this.entityManager.nativeUpdate(
			Job,
			{
				type: JobType.SNAPSHOT_SANDBOX,
				resourceType: ResourceType.SANDBOX,
				resourceId: sandbox.id,
				completedAt: null,
			},
			{
				status: JobStatus.FAILED,
				completedAt: now,
				errorMessage: SILENT_MACHINE_CAPTURE_FAILURE,
				leaseToken: null,
				leaseExpiresAt: null,
				leasedBySessionId: null,
				projectionStatus: JobProjectionStatus.PENDING,
				updatedAt: now,
			}
		);
	}
}
