/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { keysetPages } from '../../common/utils/pagination/keyset-pages.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { UNBUDGETED_START } from '../../workload/constants/start-admission.constants';
import { Workload } from '../../workload/entities/workload.entity';
import { WhenMachineUnavailable } from '../../workload/enums/when-machine-unavailable.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { WorkloadStopCause } from '../../workload/enums/workload-stop-cause.enum';
import { WorkloadLifecycleService } from '../../workload/services/lifecycle/workload-lifecycle.service';
import { MACHINE_REVOCATION_RESTORE } from '../constants/machine.constants';
import { Machine } from '../entities/machine.entity';
import { MachineRevocation } from '../entities/machine-revocation.entity';
import { MachineRevocationState } from '../enums/machine-revocation-state.enum';
import { MachineState } from '../enums/machine-state.enum';
import { RETIRED_MACHINE_STATES } from '../utils/machine-lock.util';
import { openRevocation } from '../utils/machine-revocation.util';

const RESTARTED_OWNER_KINDS = [
	WorkloadOwnerKind.SANDBOX,
	WorkloadOwnerKind.SERVICE,
	WorkloadOwnerKind.PREVIEW,
] as const;

interface Restoration {
	failed: boolean;
	waiting: boolean;
}

const NOTHING_TO_RESTORE: Restoration = {
	failed: false,
	waiting: false,
};

@Injectable()
export class MachineRevocationRestoreService {
	private readonly logger = new Logger(MachineRevocationRestoreService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceActionService,
		private readonly workloads: WorkloadLifecycleService
	) {}

	async restoreCancelled(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const limit = MACHINE_REVOCATION_RESTORE.BATCH_SIZE;
			let after: string | null = null;
			do {
				const page: MachineRevocation[] = await this.entityManager.find(
					MachineRevocation,
					{
						state: MachineRevocationState.CANCELLED,
						restoredAt: null,
						...(after ? { id: { $gt: after } } : {}),
					},
					{ orderBy: { id: 'asc' }, limit, disableIdentityMap: true }
				);
				for (const revocation of page) await this.restore(revocation);
				after = page.length === limit ? (page.at(-1)?.id ?? null) : null;
			} while (after !== null);
		});
	}

	private async restore(revocation: MachineRevocation): Promise<void> {
		const restoration = await this.restoreWorkloads(revocation);
		if (restoration === null) return;
		const { failed, waiting } = restoration;
		const attempts = revocation.restoreAttempts + (failed ? 1 : 0);
		const exhausted =
			failed && attempts >= MACHINE_REVOCATION_RESTORE.MAX_ATTEMPTS;
		const restored = !failed && !waiting;
		const recorded = await this.entityManager.nativeUpdate(
			MachineRevocation,
			{
				id: revocation.id,
				state: MachineRevocationState.CANCELLED,
				restoredAt: null,
			},
			{
				restoreAttempts: attempts,
				restoredAt:
					restored || exhausted ? await databaseNow(this.entityManager) : null,
			}
		);
		if (recorded === 0) return;
		if (exhausted) {
			this.logger.error(
				`The workloads that the revocation of machine ${revocation.machineId} stopped did not all start again after ${MACHINE_REVOCATION_RESTORE.MAX_ATTEMPTS} tries; their owners can start them by hand`
			);
		} else if (restored) {
			this.logger.log(
				`Restored the workloads on machine ${revocation.machineId} that its cancelled revocation had stopped`
			);
		}
	}

	private async restoreWorkloads({
		machineId,
	}: MachineRevocation): Promise<Restoration | null> {
		const machine = await this.entityManager.findOne(Machine, machineId, {
			fields: ['id', 'state', 'draining', 'withdrawnAt'],
			disableIdentityMap: true,
		});
		if (!machine || RETIRED_MACHINE_STATES.includes(machine.state)) {
			return NOTHING_TO_RESTORE;
		}
		if (
			machine.state !== MachineState.READY ||
			(await openRevocation(this.entityManager, machineId)) !== null
		) {
			return null;
		}
		return this.restoreHeld(machine);
	}

	private async restoreHeld({
		id: machineId,
		draining,
		withdrawnAt,
	}: Pick<Machine, 'id' | 'draining' | 'withdrawnAt'>): Promise<Restoration> {
		if (draining || withdrawnAt !== null) return NOTHING_TO_RESTORE;
		const held = {
			machineId,
			desiredState: WorkloadDesiredState.STOPPED,
			stopRequest: { cause: WorkloadStopCause.MACHINE_HELD },
			ownerKind: { $in: [...RESTARTED_OWNER_KINDS] },
		} satisfies FilterQuery<Workload>;
		const waiting =
			(await this.entityManager.count(Workload, { ...held, pending: true })) >
			0;
		let failed = false;
		for await (const page of keysetPages({
			limit: MACHINE_REVOCATION_RESTORE.BATCH_SIZE,
			load: (after: string | null, limit) =>
				this.entityManager.find(
					Workload,
					{
						...held,
						state: WorkloadState.STOPPED,
						pending: false,
						...(after ? { id: { $gt: after } } : {}),
					},
					{ orderBy: { id: 'asc' }, limit }
				),
			keyOf: ({ id }) => id,
		})) {
			failed = !(await this.startAll(machineId, page)) || failed;
		}
		return { failed, waiting };
	}

	private async startAll(
		machineId: string,
		workloads: readonly Workload[]
	): Promise<boolean> {
		let started = true;
		const startedServices = new Set<string>();
		for (const workload of workloads) {
			const ofService = workload.ownerKind === WorkloadOwnerKind.SERVICE;
			if (ofService && startedServices.has(workload.ownerId)) continue;
			try {
				await this.start(workload);
				if (ofService) startedServices.add(workload.ownerId);
			} catch (error) {
				started = false;
				this.logger.warn(
					`Workload ${workload.id} on machine ${machineId} did not start again yet: ${errorMessage(error)}`
				);
			}
		}
		return started;
	}

	private async start(workload: Workload): Promise<void> {
		if (workload.ownerKind === WorkloadOwnerKind.SERVICE) {
			await this.services.start(workload.organizationId, workload.ownerId);
			return;
		}
		await this.workloads.start(
			workload,
			{ whenMachineUnavailable: WhenMachineUnavailable.FAIL },
			UNBUDGETED_START
		);
	}
}
