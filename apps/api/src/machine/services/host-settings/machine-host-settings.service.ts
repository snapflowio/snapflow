/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	Logger,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { MACHINE_UNPOSTED_LIMITS } from '@snapflow/schemas/machine/constants/machine-host-settings.constants';
import { recordMachinePublicAddress } from '../../../abuse/queries/machine-public-address.query';
import { errorMessage } from '../../../common/utils/error/error.util';
import { publicIpv4Address } from '../../../common/utils/ip-address.util';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { listingTrafficCapGb } from '../../../marketplace/queries/listing-traffic-cap.query';
import { isEdgeAddress } from '../../../networking/queries/edge-address.query';
import { SettingsEvents } from '../../../settings/constants/settings.constants';
import type { SettingsChangedEvent } from '../../../settings/events/settings-changed.event';
import { SettingsService } from '../../../settings/services/settings.service';
import { benchmarkRunning } from '../../../verification/queries/benchmark-running.query';
import {
	MACHINE_HOST_SETTINGS_WAKE_TOPIC,
	MachineHostSettingsErrorCode,
} from '../../constants/machine-host-settings.constants';
import type { RentMachineGpuDto } from '../../dto/machine-gpu-card.dto';
import type {
	MachineHostSettingsDocumentDto,
	MachineHostSettingsDto,
} from '../../dto/machine-host-settings.dto';
import { Machine } from '../../entities/machine.entity';
import type { MachineSession } from '../../entities/machine-session.entity';
import { MachineState } from '../../enums/machine-state.enum';
import {
	assertGpuWorkReported,
	cpuCustomerWorkloadCount,
} from '../../queries/machine-gpu-work.query';
import {
	applyMachineHostSettings,
	machineHostSettings,
	machineHostSettingsDocument,
} from '../../utils/host-settings/machine-host-settings.util';
import {
	MACHINE_TRAFFIC_SETTING_KEYS,
	machineTrafficPolicy,
	UNMEASURED_LINKS,
} from '../../utils/host-settings/machine-traffic-policy.util';
import { gpuAvailability } from '../../utils/machine-gpu.util';
import { MachineLocationService } from '../connection/machine-location.service';
import { MachineRuntimePolicyService } from '../connection/machine-runtime-policy.service';

@Injectable()
export class MachineHostSettingsService {
	private readonly logger = new Logger(MachineHostSettingsService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly wakes: ControlWakeService,
		private readonly settings: SettingsService,
		private readonly runtimePolicy: MachineRuntimePolicyService,
		private readonly machineLocation: MachineLocationService
	) {}

	set(machineId: string, settings: MachineHostSettingsDto): Promise<Machine> {
		assertUnpostedInRange(settings.maxUnpostedMicroUsd);
		return this.update(machineId, () => settings);
	}

	setRentGpu(machineId: string, rent: RentMachineGpuDto): Promise<Machine> {
		return this.update(machineId, (current) => ({ ...current, ...rent }));
	}

	private update(
		machineId: string,
		change: (current: MachineHostSettingsDto) => MachineHostSettingsDto
	): Promise<Machine> {
		return this.entityManager.fork().transactional(async (manager) => {
			const machine = await manager.findOneOrFail(
				Machine,
				{ id: machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const settings = change(machineHostSettings(machine.hostSettings));
			if (settings.rentGpu && !machine.hostSettings.rentGpu) {
				await assertNoCpuCustomers(manager, machine);
			}
			if (!settings.rentGpu && machine.hostSettings.rentGpu) {
				await assertGpuWorkReported(manager, machine);
			}
			applyMachineHostSettings(machine.hostSettings, settings);
			Object.assign(machine, gpuAvailability(machine));
			await manager.flush();
			this.wakes.notifyAfterCommit(manager, MACHINE_HOST_SETTINGS_WAKE_TOPIC, [
				machineId,
			]);
			return machine;
		});
	}

	async document(
		session: MachineSession,
		clientIp: string | undefined
	): Promise<MachineHostSettingsDocumentDto> {
		const { machineId } = session;
		const manager = this.entityManager.fork();
		const [machine, monthlyTrafficCapGb, settings, benchmarking] =
			await Promise.all([
				manager.findOneOrFail(
					Machine,
					{ id: machineId },
					{
						fields: [
							'organizationId',
							'hostSettings',
							'stoppedGpuCards',
							'networkUplinkMbps',
							'networkDownlinkMbps',
						],
					}
				),
				listingTrafficCapGb(manager, machineId),
				this.settings.get(),
				benchmarkRunning(manager, machineId),
			]);
		if (clientIp) {
			await this.machineLocation.withdrawIfSanctioned(machineId, clientIp);
		}
		const publicAddress = publicIpv4Address(clientIp);
		if (publicAddress) {
			await recordMachinePublicAddress(manager, machineId, publicAddress);
		}
		return machineHostSettingsDocument(
			machine,
			machineTrafficPolicy(
				benchmarking ? UNMEASURED_LINKS : machine,
				settings,
				monthlyTrafficCapGb
			),
			publicAddress ? [publicAddress] : [],
			publicAddress && (await isEdgeAddress(manager, publicAddress))
				? [publicAddress]
				: [],
			this.runtimePolicy.forSession(session)
		);
	}

	@OnEvent(SettingsEvents.CHANGED)
	async onSettingsChanged(event: SettingsChangedEvent): Promise<void> {
		if (!event.changed(...MACHINE_TRAFFIC_SETTING_KEYS)) return;
		try {
			const machines = await this.entityManager
				.fork()
				.find(
					Machine,
					{ state: { $ne: MachineState.DECOMMISSIONED } },
					{ fields: ['id'] }
				);
			this.wakes.notify(
				MACHINE_HOST_SETTINGS_WAKE_TOPIC,
				machines.map((machine) => machine.id)
			);
		} catch (error) {
			this.logger.error(
				`Could not wake machines for new traffic settings: ${errorMessage(error)}`
			);
		}
	}
}

async function assertNoCpuCustomers(
	manager: EntityManager,
	{ id }: Pick<Machine, 'id'>
): Promise<void> {
	const running = await cpuCustomerWorkloadCount(manager, id);
	if (running === 0) return;
	throw new ConflictException({
		code: MachineHostSettingsErrorCode.CUSTOMERS_ON_MACHINE,
		message: `Customers still have ${running} ${running === 1 ? 'app or sandbox' : 'apps or sandboxes'} on this machine. A machine that rents its GPU takes only GPU customers, so turn GPU renting on once they are gone. Pause the machine to take no new ones`,
	});
}

function assertUnpostedInRange(maxUnpostedMicroUsd: string | null): void {
	if (
		maxUnpostedMicroUsd === null ||
		BigInt(maxUnpostedMicroUsd) <= MACHINE_UNPOSTED_LIMITS.MAXIMUM
	) {
		return;
	}
	throw new BadRequestException({
		code: MachineHostSettingsErrorCode.UNPOSTED_TOO_LARGE,
		message: `The maximum unposted earnings are at most ${MACHINE_UNPOSTED_LIMITS.MAXIMUM} micro-USD`,
	});
}
