/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ForeignKeyConstraintViolationException } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import { errorConstraint } from '../../common/utils/error/error.util';
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Job } from '../../machine-job/entities/job.entity';
import { JobProjectionStatus } from '../../machine-job/enums/job-projection-status.enum';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { syncListedSince } from '../../marketplace/utils/listings/listing-offer.util';
import { VolumeMachineRetirement } from '../../notification/utils/volume-notice-copy.util';
import { enqueueVolumeMachineRetiredNotice } from '../../notification/utils/workload-notice-outbox.util';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import {
	retiredVolumeOrganizationIds,
	retiringVolumeCounts,
} from '../../volume/queries/volume-retirement.query';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	MACHINE_DECOMMISSIONED_JOB_FAILURE,
	MACHINE_DECOMMISSIONED_MESSAGE,
	MACHINE_ERASE_PENDING_MESSAGE,
	MACHINE_EVACUATION_ACTIVE_MESSAGE,
	MACHINE_HELD_DELETE_MESSAGE,
	MACHINE_IDENTITY_REVOKED_REASON,
	MACHINE_REVOCATION_FINAL_MESSAGE,
	MACHINE_REVOKED_DELETE_MESSAGE,
	MACHINE_REVOKED_JOB_FAILURE,
	MACHINE_REVOKED_REASON,
} from '../constants/machine.constants';
import type { MachineUpdateStatusDto } from '../dto/machine-update-status.dto';
import {
	MACHINE_NAME_UNIQUE_CONSTRAINT,
	Machine,
} from '../entities/machine.entity';
import { MachineSession } from '../entities/machine-session.entity';
import { MachineApiErrorCode } from '../enums/machine-api-error-code.enum';
import { MachineRevocationState } from '../enums/machine-revocation-state.enum';
import { MachineState } from '../enums/machine-state.enum';
import { MachineNotFoundException } from '../exceptions/machine-not-found.exception';
import { activeWorkloadCounts } from '../queries/machine-active-workload-count.query';
import type { CreateMachineInput } from '../types/machine.types';
import {
	isMachineDraining,
	wakeSettlementOnDrainingChange,
} from '../utils/machine-draining.util';
import { lockMachineForUpdate } from '../utils/machine-lock.util';
import {
	eraseOrder,
	hasFinalRevocation,
	isEvacuating,
	openRevocation,
	recordHostLeaving,
} from '../utils/machine-revocation.util';
import { releasesUpdateSlot } from '../utils/updates/machine-update-slot.util';
import { MachineEdgeFenceService } from './connection/machine-edge-fence.service';

function volumeRetirement(
	revoked: boolean,
	eraseOrdered: boolean
): VolumeMachineRetirement {
	if (eraseOrdered) return VolumeMachineRetirement.HELD;
	return revoked
		? VolumeMachineRetirement.ERASED
		: VolumeMachineRetirement.HOST;
}

@Injectable()
export class MachineAdministrationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly edgeFence: MachineEdgeFenceService,
		private readonly wakes: ControlWakeService
	) {}

	async create(
		createMachineDto: CreateMachineInput,
		manager?: EntityManager
	): Promise<Machine> {
		const machine = new Machine({
			organizationId: createMachineDto.organizationId,
			name: createMachineDto.name,
			appVersion: createMachineDto.appVersion,
		});

		try {
			const entityManager = manager ?? this.entityManager;
			entityManager.persist(machine);
			await entityManager.flush();
			return machine;
		} catch (error) {
			if (isUniqueViolation(error)) {
				if (errorConstraint(error) === MACHINE_NAME_UNIQUE_CONSTRAINT) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.NAME_TAKEN,
							`A machine named ${createMachineDto.name} already exists in this organization. Choose another name.`
						)
					);
				}
				throw new ConflictException(
					apiError(
						MachineApiErrorCode.IDENTITY_REGISTERED,
						'This machine is already registered. Use the existing machine instead.'
					)
				);
			}
			throw error;
		}
	}

	async revokeIdentity(id: string): Promise<void> {
		await this.entityManager.transactional(async (manager) =>
			this.revokeLocked(manager, id, MachineState.DISABLED, {
				keepIdentity: (await eraseOrder(manager, id)) !== null,
			})
		);
	}

	async retireRevoked(
		manager: EntityManager,
		id: string,
		{ keepIdentity = false }: { keepIdentity?: boolean } = {}
	): Promise<void> {
		await this.revokeLocked(manager, id, MachineState.REVOKED, {
			reason: MACHINE_REVOKED_REASON,
			keepIdentity,
		});
		await this.failOpenJobs(manager, id, MACHINE_REVOKED_JOB_FAILURE);
		await this.noticeRetiredVolumes(
			manager,
			id,
			keepIdentity
				? VolumeMachineRetirement.HELD
				: VolumeMachineRetirement.ERASED
		);
	}

	private async noticeRetiredVolumes(
		manager: EntityManager,
		id: string,
		retirement: VolumeMachineRetirement
	): Promise<void> {
		for (const organizationId of await retiredVolumeOrganizationIds(
			manager,
			id
		)) {
			await enqueueVolumeMachineRetiredNotice(
				manager,
				organizationId,
				id,
				retirement
			);
		}
	}

	private async revokeLocked(
		manager: EntityManager,
		id: string,
		state: MachineState,
		{
			reason: newReason,
			keepIdentity = false,
		}: { reason?: string; keepIdentity?: boolean } = {}
	): Promise<void> {
		const machine = await lockMachineForUpdate(manager, id);
		if (!machine) throw new MachineNotFoundException(id);
		const retired =
			machine.state === MachineState.DECOMMISSIONED ||
			(machine.state === MachineState.REVOKED &&
				state === MachineState.DISABLED);
		const finalState = retired ? machine.state : state;
		const reason =
			newReason ??
			(retired ? machine.readinessReason : MACHINE_IDENTITY_REVOKED_REASON);
		const identityRetired =
			machine.identityPublicKey === null && machine.identityKeyId === null;
		if (
			(keepIdentity || identityRetired) &&
			machine.state === finalState &&
			machine.readinessReason === reason
		) {
			return;
		}
		const now = await databaseNow(manager);
		if (!keepIdentity) {
			machine.identityPublicKey = null;
			machine.identityKeyId = null;
			machine.identityKeyRegisteredAt = null;
		}
		machine.draining = true;
		machine.state = finalState;
		await syncListedSince(manager, machine);
		machine.readinessReason = reason;
		machine.sshHostPublicKey = null;
		machine.serviceHealth = null;
		machine.runtimeCapabilities = null;
		machine.updateStatus = null;
		machine.lastChecked = null;
		machine.sessionGeneration += 1;
		machine.sessionExpiresAt = null;
		await manager.nativeUpdate(
			MachineSession,
			{ machineId: id, revokedAt: null },
			{ revokedAt: now, updatedAt: now }
		);
		await this.edgeFence.republish(manager, id, now);
	}

	private async failOpenJobs(
		manager: EntityManager,
		id: string,
		errorMessage: string
	): Promise<void> {
		const now = await databaseNow(manager);
		await manager.nativeUpdate(
			Job,
			{ machineId: id, completedAt: null },
			{
				status: JobStatus.FAILED,
				completedAt: now,
				errorMessage,
				leaseToken: null,
				leaseExpiresAt: null,
				leasedBySessionId: null,
				projectionStatus: JobProjectionStatus.PENDING,
				projectionError: null,
				updatedAt: now,
			}
		);
	}

	private updateLocked(
		id: string,
		update: (machine: Machine, manager: EntityManager) => void | Promise<void>
	): Promise<Machine> {
		return this.entityManager.transactional(async (manager) => {
			const machine = await lockMachineForUpdate(manager, id);
			if (!machine) throw new MachineNotFoundException(id);
			const wasDraining = isMachineDraining(machine);
			await update(machine, manager);
			wakeSettlementOnDrainingChange(this.wakes, manager, machine, wasDraining);
			return machine;
		});
	}

	private async assertNoRevocationRecord(
		manager: EntityManager,
		id: string
	): Promise<void> {
		const revocation = await openRevocation(manager, id);
		if (revocation?.state === MachineRevocationState.ERASE_ORDERED) {
			throw new ConflictException(
				apiError(
					MachineApiErrorCode.ERASE_PENDING,
					MACHINE_ERASE_PENDING_MESSAGE
				)
			);
		}
		if (revocation || (await hasFinalRevocation(manager, id))) {
			throw new ConflictException(
				apiError(
					MachineApiErrorCode.DELETE_BLOCKED,
					revocation
						? MACHINE_HELD_DELETE_MESSAGE
						: MACHINE_REVOKED_DELETE_MESSAGE
				)
			);
		}
	}

	async remove(id: string): Promise<void> {
		try {
			await this.entityManager.transactional(async (manager) => {
				const machine = await lockMachineForUpdate(manager, id);
				if (!machine) throw new MachineNotFoundException();
				await this.assertNoRevocationRecord(manager, id);
				if (!machine.unschedulable && !machine.draining) {
					throw new BadRequestException(
						apiError(
							MachineApiErrorCode.DELETE_BLOCKED,
							'The machine still accepts sandboxes. Pause or decommission it, then delete it.'
						)
					);
				}
				const sandbox = await manager.findOne(
					Workload,
					{
						machineId: id,
						state: { $nin: [WorkloadState.ARCHIVED, WorkloadState.DESTROYED] },
					},
					{ fields: ['id'], disableIdentityMap: true }
				);
				if (sandbox) {
					throw new BadRequestException(
						apiError(
							MachineApiErrorCode.DELETE_BLOCKED,
							'The machine still has sandboxes. Move or delete them, then delete the machine.'
						)
					);
				}
				const volumes = await manager.count(Volume, {
					homeMachineId: id,
					state: { $ne: VolumeState.DELETED },
				});
				if (volumes > 0 && machine.state === MachineState.DECOMMISSIONED) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.DELETE_BLOCKED,
							`Customers can still restore the volumes this machine stored (${volumes}), so its record cannot be deleted yet.`
						)
					);
				}
				if (volumes > 0) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.DELETE_BLOCKED,
							`Volumes are still stored on this machine (${volumes}). Decommission it instead; Snapflow takes a final backup of each volume before it retires the machine.`
						)
					);
				}
				await manager.nativeDelete(Machine, { id });
			});
		} catch (error) {
			if (error instanceof ForeignKeyConstraintViolationException) {
				throw new BadRequestException(
					apiError(
						MachineApiErrorCode.DELETE_BLOCKED,
						'Snapflow keeps records about this machine, such as benchmarks, sandboxes or charges, so it cannot be deleted. To retire it, decommission it and leave it in the list.'
					)
				);
			}
			throw error;
		}
	}

	updateSchedulingStatus(id: string, unschedulable: boolean): Promise<Machine> {
		return this.updateLocked(id, (machine, manager) => {
			if (machine.staffPause) {
				if (!unschedulable) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.PAUSED_BY_STAFF,
							`Snapflow paused this machine and only Snapflow can resume it. Reason: ${machine.staffPause.reason}`
						)
					);
				}
				machine.staffPause = { ...machine.staffPause, pausedByHost: true };
			}
			machine.unschedulable = unschedulable;
			return syncListedSince(manager, machine);
		});
	}

	async pauseByStaff(id: string, reason: string): Promise<void> {
		await this.updateLocked(id, (machine, manager) => {
			machine.staffPause = {
				reason,
				pausedByHost: machine.staffPause?.pausedByHost ?? machine.unschedulable,
			};
			machine.unschedulable = true;
			return syncListedSince(manager, machine);
		});
	}

	async liftStaffPause(id: string): Promise<void> {
		await this.updateLocked(id, (machine, manager) => {
			if (!machine.staffPause) {
				throw new ConflictException(
					apiError(
						MachineApiErrorCode.NOT_PAUSED_BY_STAFF,
						'Snapflow has not paused this machine. If the host paused it, only the host can resume it.'
					)
				);
			}
			machine.unschedulable = machine.staffPause.pausedByHost;
			machine.staffPause = null;
			return syncListedSince(manager, machine);
		});
	}

	updateDrainingStatus(id: string, draining: boolean): Promise<Machine> {
		return this.updateLocked(id, async (machine, manager) => {
			const revocation = await openRevocation(manager, id);
			if (!draining && revocation) {
				throw new ConflictException(
					revocation.state === MachineRevocationState.ERASE_ORDERED
						? apiError(
								MachineApiErrorCode.REVOKED,
								MACHINE_REVOCATION_FINAL_MESSAGE
							)
						: apiError(
								MachineApiErrorCode.REVOCATION_EVACUATING,
								MACHINE_EVACUATION_ACTIVE_MESSAGE
							)
				);
			}
			if (!draining && machine.state === MachineState.DECOMMISSIONED) {
				throw new ConflictException(
					apiError(MachineApiErrorCode.REVOKED, MACHINE_DECOMMISSIONED_MESSAGE)
				);
			}
			machine.draining = draining;
			if (!draining) machine.withdrawnAt = null;
			if (draining) {
				await recordHostLeaving(manager, machine, { withdrawn: false });
			}
			await syncListedSince(manager, machine);
		});
	}

	async withdraw(id: string): Promise<Machine> {
		return this.entityManager.transactional(async (manager) => {
			const machine = await lockMachineForUpdate(manager, id);
			if (!machine) throw new MachineNotFoundException();
			const wasDraining = isMachineDraining(machine);
			machine.draining = true;
			wakeSettlementOnDrainingChange(this.wakes, manager, machine, wasDraining);
			machine.withdrawnAt ??= await databaseNow(manager);
			await recordHostLeaving(manager, machine, { withdrawn: true });
			await syncListedSince(manager, machine);
			return machine;
		});
	}

	reportUpdateStatus(
		id: string,
		status: MachineUpdateStatusDto
	): Promise<Machine> {
		return this.updateLocked(id, (machine) => {
			machine.updateStatus = status;
			if (releasesUpdateSlot(status.phase)) machine.updateSlotGrantedAt = null;
		});
	}

	async decommission(id: string): Promise<boolean> {
		return this.entityManager.transactional(async (manager) => {
			const machine = await lockMachineForUpdate(manager, id);
			if (!machine) throw new MachineNotFoundException(id);
			const revocation = await openRevocation(manager, id);
			const revoked = machine.state === MachineState.REVOKED;
			if (
				machine.withdrawnAt === null ||
				machine.state === MachineState.DECOMMISSIONED ||
				(revocation !== null && isEvacuating(revocation)) ||
				((await activeWorkloadCounts(manager, [id])).get(id) ?? 0) > 0 ||
				((await retiringVolumeCounts(manager, [id])).get(id) ?? 0) > 0
			) {
				return false;
			}
			const eraseOrdered =
				revocation?.state === MachineRevocationState.ERASE_ORDERED;
			await this.revokeLocked(manager, id, MachineState.DECOMMISSIONED, {
				reason:
					revoked || eraseOrdered
						? MACHINE_REVOKED_REASON
						: MACHINE_IDENTITY_REVOKED_REASON,
				keepIdentity: eraseOrdered,
			});
			await this.failOpenJobs(manager, id, MACHINE_DECOMMISSIONED_JOB_FAILURE);
			await this.noticeRetiredVolumes(
				manager,
				id,
				volumeRetirement(revoked, eraseOrdered)
			);
			return true;
		});
	}
}
