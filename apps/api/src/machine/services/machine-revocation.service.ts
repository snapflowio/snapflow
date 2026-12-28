/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { apiError } from '../../common/utils/error/api-error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { syncListedSince } from '../../marketplace/utils/listings/listing-offer.util';
import { enqueueRealtimeOutboxEvent } from '../../notification/utils/realtime-outbox.util';
import { SettlementAlertKind } from '../../settlement/constants/settlement-alert.constants';
import { SanctionsCase } from '../../settlement/entities/sanctions/sanctions-case.entity';
import {
	type ConfirmedCase,
	lockedConfirmedCase,
} from '../../settlement/queries/sanctions/service-stopping-cases.query';
import { SettlementAlertService } from '../../settlement/services/alerts/settlement-alert.service';
import {
	MACHINE_REVOCATION_EVACUATING_MESSAGE,
	MACHINE_REVOCATION_WITHDRAWN_MESSAGE,
} from '../constants/machine.constants';
import { MachineEvents } from '../constants/machine-events.constants';
import type { MachineRevocationDto } from '../dto/machine-revocation.dto';
import { Machine } from '../entities/machine.entity';
import type { MachineRevocation } from '../entities/machine-revocation.entity';
import { MachineApiErrorCode } from '../enums/machine-api-error-code.enum';
import { MachineRevocationState } from '../enums/machine-revocation-state.enum';
import { MachineErasedUnconfirmedEvent } from '../events/machine-erased-unconfirmed.event';
import { MachineNotFoundException } from '../exceptions/machine-not-found.exception';
import { machineSilent } from '../queries/machine-evacuation.query';
import {
	isMachineDraining,
	wakeSettlementOnDrainingChange,
} from '../utils/machine-draining.util';
import {
	advanceEvacuation,
	type EvacuationLimits,
	evacuationEnd,
} from '../utils/machine-evacuation.util';
import { lockMachineForUpdate } from '../utils/machine-lock.util';
import {
	openRevocation,
	orderErase,
	recordErase,
	revocationStanding,
	withdrawEraseOrder,
} from '../utils/machine-revocation.util';
import { MachineAdministrationService } from './machine-administration.service';

export const RevocationStanding = {
	NONE: 'none',
	EVACUATING: 'evacuating',
	ERASE_ORDERED: 'erase_ordered',
} as const;

export type RevocationStanding =
	(typeof RevocationStanding)[keyof typeof RevocationStanding];

@Injectable()
export class MachineRevocationService {
	private readonly logger = new Logger(MachineRevocationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineAdministration: MachineAdministrationService,
		private readonly wakes: ControlWakeService,
		private readonly config: TypedConfigService,
		private readonly alerts: SettlementAlertService
	) {}

	standing(machineId: string): Promise<MachineRevocationDto | null> {
		return revocationStanding(this.entityManager.fork(), machineId);
	}

	async confirm(machineId: string): Promise<void> {
		const standing = await this.settle(machineId);
		if (standing === RevocationStanding.NONE) throw revocationWithdrawn();
		if (standing === RevocationStanding.EVACUATING) {
			throw revocationEvacuating();
		}
	}

	settle(machineId: string): Promise<RevocationStanding> {
		return this.entityManager.transactional((manager) =>
			this.settleLocked(manager, machineId)
		);
	}

	private async settleLocked(
		manager: EntityManager,
		machineId: string
	): Promise<RevocationStanding> {
		const owner = await manager.findOne(
			Machine,
			{ id: machineId },
			{ fields: ['organizationId'], disableIdentityMap: true }
		);
		if (!owner) throw new MachineNotFoundException(machineId);
		const confirmed = await lockedConfirmedCase(manager, owner.organizationId);
		const machine = await lockMachineForUpdate(manager, machineId);
		if (!machine) throw new MachineNotFoundException(machineId);
		const revocation = await openRevocation(manager, machineId, { lock: true });
		if (!revocation) return RevocationStanding.NONE;
		const now = await databaseNow(manager);
		const wasDraining = isMachineDraining(machine);
		const standing =
			revocation.state === MachineRevocationState.ERASE_ORDERED
				? await this.followOrder(manager, machine, revocation, confirmed, now)
				: await this.advance(manager, machine, revocation, confirmed, now);
		wakeSettlementOnDrainingChange(this.wakes, manager, machine, wasDraining);
		await manager.flush();
		if (
			standing === RevocationStanding.ERASE_ORDERED &&
			(await machineSilent(manager, machineId))
		) {
			await this.machineAdministration.retireRevoked(manager, machineId, {
				keepIdentity: true,
			});
			this.logger.warn(
				`Machine ${machineId} is ordered to erase and stopped reporting; retired it as revoked. Its erase order stands while the sanctions case stays confirmed and until the machine reports the erase`
			);
		}
		return standing;
	}

	private async followOrder(
		manager: EntityManager,
		machine: Machine,
		revocation: MachineRevocation,
		confirmed: ConfirmedCase | null,
		now: Date
	): Promise<RevocationStanding> {
		const orderedUnder = revocation.eraseCaseId;
		if (confirmed === null) {
			const evacuating = await withdrawEraseOrder(
				manager,
				machine,
				revocation,
				now
			);
			this.logger.warn(
				`Withdrew the erase order of machine ${machine.id}: sanctions case ${orderedUnder} is no longer confirmed and no other case of the organization is. ${evacuating ? 'Another case still stops service, so the machine is evacuating again and nothing is erased' : 'The machine is back as it was and nothing is erased'}`
			);
			return evacuating
				? RevocationStanding.EVACUATING
				: RevocationStanding.NONE;
		}
		if (orderedUnder !== confirmed.id) {
			revocation.eraseCaseId = confirmed.id;
			this.logger.warn(
				`The erase order of machine ${machine.id} now stands under confirmed sanctions case ${confirmed.id}: case ${orderedUnder} is no longer confirmed`
			);
		}
		return RevocationStanding.ERASE_ORDERED;
	}

	private async advance(
		manager: EntityManager,
		machine: Machine,
		revocation: MachineRevocation,
		confirmed: ConfirmedCase | null,
		now: Date
	): Promise<RevocationStanding> {
		const limits = this.limits();
		await advanceEvacuation(manager, revocation, machine, now, limits);
		const end =
			confirmed === null
				? null
				: evacuationEnd(revocation, now, confirmed, limits);
		if (confirmed === null || end === null) {
			return RevocationStanding.EVACUATING;
		}
		orderErase(revocation, now, confirmed);
		machine.draining = true;
		await syncListedSince(manager, machine);
		this.logger.warn(
			`Ordered machine ${machine.id} to erase its disks under sanctions case ${confirmed.id}: its evacuation ended as ${end} with ${revocation.remainingWorkloads} workloads and ${revocation.remainingVolumes} unsaved volumes of other organizations left`
		);
		return RevocationStanding.ERASE_ORDERED;
	}

	async complete(machineId: string): Promise<void> {
		const recorded = await this.entityManager.transactional((manager) =>
			this.completeLocked(manager, machineId)
		);
		if (!recorded) throw revocationWithdrawn();
	}

	private async completeLocked(
		manager: EntityManager,
		machineId: string
	): Promise<boolean> {
		const owner = await manager.findOne(
			Machine,
			{ id: machineId },
			{ fields: ['organizationId'], disableIdentityMap: true }
		);
		if (!owner) throw new MachineNotFoundException(machineId);
		const confirmed = await lockedConfirmedCase(manager, owner.organizationId);
		const machine = await lockMachineForUpdate(manager, machineId);
		if (!machine) throw new MachineNotFoundException(machineId);
		const erasedAt = await databaseNow(manager);
		const reported = await recordErase(manager, machine, erasedAt);
		if (reported === null) return false;
		const { record, orderWithdrawn } = reported;
		await manager.flush();
		await this.machineAdministration.retireRevoked(manager, machineId);
		if (confirmed !== null && !orderWithdrawn) return true;
		const orderedUnder = record.eraseCaseId
			? await manager.findOne(
					SanctionsCase,
					{ id: record.eraseCaseId },
					{ fields: ['status'], disableIdentityMap: true }
				)
			: null;
		await enqueueRealtimeOutboxEvent(
			manager,
			{
				topic: MachineEvents.ERASED_UNCONFIRMED,
				...new MachineErasedUnconfirmedEvent(
					machineId,
					machine.organizationId,
					erasedAt.toISOString(),
					record.eraseCaseId,
					orderedUnder?.status ?? null,
					orderWithdrawn
				),
			},
			`${MachineEvents.ERASED_UNCONFIRMED}:${record.id}`
		);
		this.logger.error(
			`Machine ${machineId} reported its erase ${orderWithdrawn ? 'after its erase order was withdrawn' : 'while no sanctions case of its organization is confirmed'}; recorded it as erased and retired the machine`
		);
		return true;
	}

	@OnAsyncEvent({ event: MachineEvents.ERASED_UNCONFIRMED })
	async handleErasedUnconfirmed({
		machineId,
		organizationId,
		erasedAt,
		eraseCaseId,
		eraseCaseStatus,
		orderWithdrawn,
	}: MachineErasedUnconfirmedEvent): Promise<void> {
		const orderedUnder =
			eraseCaseId === null
				? 'the sanctions case it was ordered under is not on record'
				: `sanctions case ${eraseCaseId} it was ordered under is ${eraseCaseStatus ?? 'gone'}`;
		const standing = orderWithdrawn
			? 'its erase order had been withdrawn before the report arrived, so the machine erased while the withdrawal was on its way'
			: 'no sanctions case of the organization is confirmed any more';
		await this.alerts.record(
			this.entityManager.fork(),
			SettlementAlertKind.MACHINE_ERASED_UNCONFIRMED,
			`Machine ${machineId} of organization ${organizationId} reported at ${erasedAt} that it erased its disks, but ${standing}: ${orderedUnder}. The erase is recorded and cannot be undone: the workloads and volumes that were on the machine are gone and its identity is retired. Tell the host what happened and that the machine has to enroll again.`,
			machineId
		);
	}

	private limits(): EvacuationLimits {
		return {
			stallMinutes: this.config.get('machines.evacuationStallMinutes'),
			maxHours: this.config.get('machines.evacuationMaxHours'),
		};
	}
}

function revocationWithdrawn(): ConflictException {
	return new ConflictException(
		apiError(
			MachineApiErrorCode.REVOCATION_WITHDRAWN,
			MACHINE_REVOCATION_WITHDRAWN_MESSAGE
		)
	);
}

function revocationEvacuating(): ConflictException {
	return new ConflictException(
		apiError(
			MachineApiErrorCode.REVOCATION_EVACUATING,
			MACHINE_REVOCATION_EVACUATING_MESSAGE
		)
	);
}
