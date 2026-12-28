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
import { MACHINE_UPDATE_ROLLOUT_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { addMilliseconds } from '../../../common/utils/time.util';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettingsService } from '../../../settings/services/settings.service';
import { MACHINE_UPDATE_ROLLOUT } from '../../constants/machine-update.constants';
import type { MachineUpdateDecisionDto } from '../../dto/machine-update-decision.dto';
import { Machine } from '../../entities/machine.entity';
import { MachineUpdateDecisionReason } from '../../enums/machine-update-decision-reason.enum';
import { machineUpdateRollout } from '../../queries/machine-update-rollout.query';
import { outdatedReleaseReason } from '../../utils/machine-release-gate.util';
import {
	effectiveMaintenanceWindow,
	maintenanceWindowContains,
} from '../../utils/updates/machine-maintenance-window.util';

@Injectable()
export class MachineUpdateDecisionService {
	private readonly logger = new Logger(MachineUpdateDecisionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService
	) {}

	async decide(
		machine: Machine,
		releaseVersion: string
	): Promise<MachineUpdateDecisionDto> {
		const maintenanceWindow = effectiveMaintenanceWindow(machine.hostSettings);
		const reason = await this.reason(
			machine,
			releaseVersion,
			maintenanceWindow
		);
		return {
			updateNow:
				reason === MachineUpdateDecisionReason.REQUIRED ||
				reason === MachineUpdateDecisionReason.WINDOW_OPEN,
			reason,
			maintenanceWindow,
		};
	}

	private async reason(
		machine: Machine,
		releaseVersion: string,
		maintenanceWindow: MachineUpdateDecisionDto['maintenanceWindow']
	): Promise<MachineUpdateDecisionReason> {
		const { minimumMachineReleaseVersion } = await this.settings.get();
		const outdated = outdatedReleaseReason(
			machine.runtimeCapabilities?.machineReleaseVersion,
			minimumMachineReleaseVersion
		);
		if (outdated !== null) {
			await this.grantSlot(this.entityManager.fork(), machine.id);
			return MachineUpdateDecisionReason.REQUIRED;
		}
		const now = await databaseNow(this.entityManager);
		if (!maintenanceWindowContains(maintenanceWindow, now)) {
			return MachineUpdateDecisionReason.OUTSIDE_WINDOW;
		}
		return this.entityManager
			.fork()
			.transactional((manager) =>
				this.claimSlot(manager, machine.id, releaseVersion)
			);
	}

	private async claimSlot(
		manager: EntityManager,
		machineId: string,
		releaseVersion: string
	): Promise<MachineUpdateDecisionReason> {
		await lockAdvisoryKey(
			manager,
			MACHINE_UPDATE_ROLLOUT.LOCK_KEY,
			MACHINE_UPDATE_ROLLOUT_LOCK_NAMESPACE
		);
		const now = await databaseNow(manager);
		const rollout = await machineUpdateRollout(manager, {
			machineId,
			releaseVersion,
			grantedSince: addMilliseconds(now, -MACHINE_UPDATE_ROLLOUT.SLOT_LEASE_MS),
			now,
		});
		const slots = Math.max(
			MACHINE_UPDATE_ROLLOUT.MINIMUM_CONCURRENT,
			Math.floor(
				rollout.fleetMachines * MACHINE_UPDATE_ROLLOUT.CONCURRENT_SHARE
			)
		);
		if (rollout.failedMachines >= slots) {
			this.logger.warn(
				`The rollout of Snapflow ${releaseVersion} is halted: it failed on ${rollout.failedMachines} connected machines (${rollout.failedMachineIds.join(', ')})`
			);
			return MachineUpdateDecisionReason.ROLLOUT_HALTED;
		}
		if (rollout.updatingMachines + rollout.failedMachines >= slots) {
			return MachineUpdateDecisionReason.ROLLOUT_BUSY;
		}
		await this.grantSlot(manager, machineId);
		return MachineUpdateDecisionReason.WINDOW_OPEN;
	}

	private async grantSlot(
		manager: EntityManager,
		machineId: string
	): Promise<void> {
		await manager.nativeUpdate(
			Machine,
			{ id: machineId },
			{ updateSlotGrantedAt: await databaseNow(manager) }
		);
	}
}
