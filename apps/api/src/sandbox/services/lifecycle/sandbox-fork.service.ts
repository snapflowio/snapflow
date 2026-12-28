/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { QueryOrder, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	UnprocessableEntityException,
} from '@nestjs/common';
import type { CursorPage } from '../../../common/dto/cursor-page.dto';
import { AccessDeniedException } from '../../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import type { HumanPrincipal } from '../../../common/types/platform-principal.types';
import { apiError } from '../../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { MachineRuntimeFeature } from '../../../machine/enums/machine-runtime-feature.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { machineSupports } from '../../../machine/utils/machine-runtime-feature.util';
import {
	MemberAccessService,
	reachesEnvironment,
} from '../../../organization/services/member-access.service';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import { workloadQuotaUsage } from '../../../organization/utils/organization-usage.util';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { SecretService } from '../../../secrets/services/secret.service';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadObservedStatus } from '../../../workload/entities/workload-observed-status.entity';
import { WorkloadPlacementErrorCode } from '../../../workload/enums/workload-placement-error-code.enum';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { StateChangeInProgressException } from '../../../workload/exceptions/state-change-in-progress.exception';
import { WorkloadRepository } from '../../../workload/repositories/workload.repository';
import { WorkloadAdmissionService } from '../../../workload/services/admission/workload-admission.service';
import { WorkloadCreateNotifier } from '../../../workload/services/lifecycle/workload-create-notifier.service';
import {
	MachineReservationService,
	type ReservedMachine,
} from '../../../workload/services/reservation/machine-reservation.service';
import { WorkloadQuotaService } from '../../../workload/services/runtime/workload-quota.service';
import { WorkloadRuntimeSpecService } from '../../../workload/services/runtime/workload-runtime-spec.service';
import { isEphemeral } from '../../../workload/utils/runtime/ephemeral.util';
import { runtimeIntentUpdate } from '../../../workload/utils/runtime/workload-runtime-intent.util';
import type { ForkSandboxDto } from '../../dto/fork-sandbox.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxFork } from '../../entities/sandbox-fork.entity';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';
import {
	forkAncestorIds,
	forkChildFilter,
} from '../../queries/sandbox-fork.query';
import {
	buildForkedWorkload,
	forkSourceMachineId,
} from '../../utils/sandbox-fork.util';
import { SandboxAdmissionService } from '../admission/sandbox-admission.service';
import {
	SANDBOX_DETAIL_POPULATE,
	SandboxService,
} from '../core/sandbox.service';
import { environmentGone } from '../core/sandbox-environment.service';

const MAXIMUM_FORK_ANCESTORS = 50;
const FORK_RESERVATION_REJECTION_LOG_LEVEL = 'warn';

@Injectable()
export class SandboxForkService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService,
		private readonly sandboxAdmission: SandboxAdmissionService,
		private readonly workloadRepository: WorkloadRepository,
		private readonly machineService: MachineService,
		private readonly machineReservations: MachineReservationService,
		private readonly organizationLimitsService: OrganizationLimitsService,
		private readonly organizations: OrganizationService,
		private readonly secretService: SecretService,
		private readonly quota: WorkloadQuotaService,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService,
		private readonly admission: WorkloadAdmissionService,
		private readonly createNotifier: WorkloadCreateNotifier,
		private readonly memberAccess: MemberAccessService
	) {}

	async forkSandbox(
		sandboxIdOrName: string,
		organizationId: string,
		dto: ForkSandboxDto,
		principal: HumanPrincipal,
		managedSecretUseAuthorized: boolean
	): Promise<Sandbox> {
		const source = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		const sourceSandbox = source.workload;
		if (source.usesSecrets && !managedSecretUseAuthorized) {
			throw new AccessDeniedException();
		}

		try {
			const machineId = forkSourceMachineId(sourceSandbox, source.usesSecrets);
			const machine = await this.machineService.findOneOrFail(machineId);
			if (!machineSupports(machine, MachineRuntimeFeature.FORK)) {
				throw new UnprocessableEntityException(
					apiError(
						SandboxErrorCode.FORK_NOT_SUPPORTED,
						'The machine running this sandbox cannot fork sandboxes. Create a new sandbox instead.'
					)
				);
			}
			const forkedSandbox = buildForkedWorkload(
				sourceSandbox,
				organizationId,
				dto.name
			);

			await this.organizations.assertActive(organizationId);
			await this.admission.assertPaymentsSignable(forkedSandbox);
			const organizationLimits =
				await this.organizationLimitsService.get(organizationId);

			const forkDiskGib = await this.observedForkDiskGib(
				sourceSandbox.id,
				machineId
			);
			Object.assign(
				forkedSandbox,
				runtimeIntentUpdate(
					forkedSandbox,
					await this.runtimeSpecs.forkIntent(
						forkedSandbox,
						sourceSandbox.id,
						forkDiskGib
					)
				)
			);

			await this.sandboxAdmission.copyVariables(sourceSandbox, forkedSandbox);

			const insertedForkedSandbox = await this.entityManager.transactional(
				async (manager) => {
					await this.quota.validateOrganizationQuotas(manager, {
						organizationLimits,
						usage: workloadQuotaUsage(forkedSandbox),
						ephemeral: isEphemeral(forkedSandbox),
					});
					return this.insertFork(
						source,
						forkedSandbox,
						machine.id,
						forkDiskGib,
						principal
					);
				}
			);

			this.createNotifier.notifyCreated(insertedForkedSandbox);

			return await this.sandboxService.findOne(insertedForkedSandbox.id);
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ConflictException(
					apiError(
						SandboxErrorCode.NAME_TAKEN,
						'A sandbox with this name already exists. Choose another name for the fork.'
					)
				);
			}

			throw environmentGone(error);
		}
	}

	private async observedForkDiskGib(
		sourceSandboxId: string,
		machineId: string
	): Promise<number> {
		const observed = await this.entityManager.findOne(
			WorkloadObservedStatus,
			{ workloadId: sourceSandboxId, machineId },
			{ fields: ['forkDiskGib'] }
		);
		if (!observed) {
			throw new StateChangeInProgressException();
		}
		return observed.forkDiskGib;
	}

	private insertFork(
		source: Sandbox,
		forkedSandbox: Workload,
		machineId: string,
		forkDiskGib: number,
		principal: HumanPrincipal
	): Promise<Workload> {
		const sourceSandbox = source.workload;
		return this.entityManager.transactional(
			async () => {
				await this.workloadRepository.updateWhere(sourceSandbox.id, {
					updateData: {
						state: WorkloadState.FORKING,
						pending: true,
					},
					whereCondition: {
						state: sourceSandbox.state,
						pending: false,
					},
				});
				return this.workloadRepository.insertWithMachineReservation(
					forkedSandbox,
					{
						reserveMachine: (manager) =>
							this.reserveForkMachine(
								manager,
								forkedSandbox,
								machineId,
								forkDiskGib
							),
						persistRelated: async (manager) => {
							const forked = await this.sandboxAdmission.persistSandbox(
								manager,
								forkedSandbox,
								{
									labels: source.labels,
									autoStopInterval: source.autoStopInterval,
									autoArchiveInterval: source.autoArchiveInterval,
									autoDeleteInterval: source.autoDeleteInterval,
									environment: source.environment,
									joinEnvironmentNetwork: source.joinEnvironmentNetwork,
									usesSecrets: source.usesSecrets,
								}
							);
							manager.persist(
								manager.create(SandboxFork, {
									id: randomUUID(),
									parentId: source.id,
									childId: forked.id,
									createdAt: forkedSandbox.createdAt,
								})
							);
							await this.secretService.copySandboxBindings(
								manager,
								forkedSandbox.organizationId,
								sourceSandbox.id,
								forkedSandbox.id,
								principal
							);
						},
					}
				);
			},
			{ propagation: TransactionPropagation.NESTED }
		);
	}

	private async reserveForkMachine(
		manager: EntityManager,
		forkedSandbox: Workload,
		machineId: string,
		forkDiskGib: number
	): Promise<ReservedMachine> {
		const reservedMachine = await this.machineReservations.reserveSpecific(
			manager,
			machineId,
			{
				...workloadSchedulingParameters(forkedSandbox),
				transientDiskGiB: forkDiskGib,
			},
			[],
			FORK_RESERVATION_REJECTION_LOG_LEVEL
		);
		if (!reservedMachine) {
			throw new BadRequestException(
				apiError(
					WorkloadPlacementErrorCode.MACHINE_UNAVAILABLE,
					'The machine of the source sandbox is unavailable or full. Try again later.'
				)
			);
		}
		return reservedMachine;
	}

	async getForkChildren(
		authContext: OrganizationAuthContext,
		sandboxIdOrName: string,
		includeDestroyed: boolean,
		limit: number,
		cursor?: string
	): Promise<CursorPage<Sandbox>> {
		const { organizationId } = authContext;
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		const forkPage = await findCursorPage(this.entityManager, SandboxFork, {
			where: forkChildFilter(organizationId, sandbox.id, includeDestroyed),
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit,
			cursor,
		});
		return {
			...forkPage,
			items: await this.hydrate(
				authContext,
				forkPage.items.map(({ childId }) => childId)
			),
		};
	}

	async getForkAncestors(
		authContext: OrganizationAuthContext,
		sandboxIdOrName: string
	): Promise<Sandbox[]> {
		const { organizationId } = authContext;
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		const ids = await forkAncestorIds(
			this.entityManager,
			organizationId,
			sandbox.id,
			MAXIMUM_FORK_ANCESTORS
		);
		return this.hydrate(authContext, ids);
	}

	private async hydrate(
		authContext: OrganizationAuthContext,
		ids: readonly string[]
	): Promise<Sandbox[]> {
		if (ids.length === 0) return [];
		const { organizationId } = authContext;
		const reachable =
			await this.memberAccess.reachableEnvironments(authContext);
		const sandboxes = await this.entityManager.find(
			Sandbox,
			{ id: { $in: [...ids] }, organizationId },
			{ populate: SANDBOX_DETAIL_POPULATE }
		);
		const byId = new Map(
			sandboxes
				.filter(({ environmentId }) =>
					reachesEnvironment(reachable, environmentId)
				)
				.map((sandbox) => [sandbox.id, sandbox])
		);
		return ids.flatMap((id) => byId.get(id) ?? []);
	}
}
