/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	GatewayTimeoutException,
	Injectable,
	UnauthorizedException,
} from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '../../common/constants/time.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { millisecondsBetween } from '../../common/utils/time.util';
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Machine } from '../../machine/entities/machine.entity';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import {
	EXPOSURE_BACKEND_STATE,
	SYSTEM_EXPOSURE_LEASE,
	SYSTEM_EXPOSURE_SERVICE,
} from '../constants/exposure.constants';
import { NETWORK_WAKE_TOPIC } from '../constants/networking.constants';
import { PROTECTED_ACCESS } from '../constants/protected-access.constants';
import type { ExposureDto } from '../dto/exposure.dto';
import type { MachineSshAccessDto, SshRelayDto } from '../dto/ssh-relay.dto';
import { Edge } from '../entities/edge.entity';
import { ExposureBackend } from '../entities/exposure-backend.entity';
import { NetworkingErrorCode } from '../enums/networking-error-code.enum';
import { SystemExposureLeaseService } from './system-exposure/system-exposure-lease.service';

type ValidSshAccess = NonNullable<
	Awaited<ReturnType<SandboxService['validateSshAccess']>>
>;

@Injectable()
export class SshRelayService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxes: SandboxService,
		private readonly systemExposures: SystemExposureLeaseService,
		private readonly wakes: ControlWakeService
	) {}

	async waitForActive(token: string): Promise<SshRelayDto> {
		const access = await this.validate(token);
		const exposure = await this.requestExposure(access);
		const deadline =
			Date.now() + PROTECTED_ACCESS.backendActivationTimeoutMilliseconds;
		for (;;) {
			const wakeVersion = this.wakes.capture(
				NETWORK_WAKE_TOPIC.EXPOSURE_ACTIVATION,
				exposure.id
			);
			const relay = await this.findRelay(access, exposure);
			if (relay) return relay;
			const remaining = deadline - Date.now();
			if (remaining <= 0 || this.wakes.isStopping()) {
				throw new GatewayTimeoutException(
					apiError(
						NetworkingErrorCode.SSH_RELAY_NOT_READY,
						'The SSH relay did not start in time. Try again in a few seconds.'
					)
				);
			}
			await this.wakes.waitForChange(
				NETWORK_WAKE_TOPIC.EXPOSURE_ACTIVATION,
				exposure.id,
				wakeVersion,
				Math.min(
					remaining,
					PROTECTED_ACCESS.backendActivationRecheckMilliseconds
				)
			);
		}
	}

	async resolveForMachine(
		token: string,
		machineId: string
	): Promise<MachineSshAccessDto> {
		const access = await this.validate(token);
		if (access.placement.machineId !== machineId) throw invalidSshAccess();
		await this.requestExposure(access);
		return {
			sandboxId: access.sandbox.id,
			expiresAt: access.access.expiresAt.toISOString(),
		};
	}

	private async validate(token: string): Promise<ValidSshAccess> {
		const access = await this.sandboxes.validateSshAccess(token);
		if (!access) throw invalidSshAccess();
		return access;
	}

	private requestExposure(access: ValidSshAccess): Promise<ExposureDto> {
		const remainingSeconds = Math.ceil(
			millisecondsBetween(new Date(), access.access.expiresAt) /
				MILLISECONDS_PER_SECOND
		);
		const durationSeconds = Math.min(
			SYSTEM_EXPOSURE_LEASE.maximumDurationSeconds,
			Math.max(SYSTEM_EXPOSURE_LEASE.minimumDurationSeconds, remainingSeconds)
		);
		return this.systemExposures.request(
			access.sandbox.organizationId,
			access.sandbox.id,
			SYSTEM_EXPOSURE_SERVICE.SSH,
			durationSeconds
		);
	}

	private async findRelay(
		access: ValidSshAccess,
		exposure: ExposureDto
	): Promise<SshRelayDto | null> {
		const manager = this.entityManager.fork();
		const observedAt = await databaseNow(manager);
		const backend = await manager.findOne(
			ExposureBackend,
			{
				exposureId: exposure.id,
				exposureGeneration: exposure.generation,
				state: EXPOSURE_BACKEND_STATE.ACTIVE,
				leaseExpiresAt: { $gt: observedAt },
			},
			{ orderBy: { activatedAt: 'DESC' } }
		);
		if (!backend?.publicPort) return null;
		const edge = await manager.findOne(Edge, { id: backend.edgeId });
		const machine = await manager.findOne(Machine, { id: backend.machineId });
		if (!edge || !machine?.sshHostPublicKey) return null;
		return {
			sandboxId: access.sandbox.id,
			machineId: backend.machineId,
			host: edge.publicHost,
			port: backend.publicPort,
			machineHostPublicKey: machine.sshHostPublicKey,
			expiresAt: access.access.expiresAt.toISOString(),
		};
	}
}

function invalidSshAccess(): UnauthorizedException {
	return new UnauthorizedException(
		apiError(
			NetworkingErrorCode.SSH_ACCESS_INVALID,
			'The SSH access is invalid or expired. Create new SSH access for the sandbox.'
		)
	);
}
