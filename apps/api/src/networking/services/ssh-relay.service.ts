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
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { millisecondsBetween } from '../../common/utils/time.util';
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Machine } from '../../machine/entities/machine.entity';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import { SYSTEM_EXPOSURE_LEASE } from '../constants/exposure.constants';
import type { ExposureDto } from '../dto/exposure.dto';
import type { MachineSshAccessDto } from '../dto/ssh-relay.dto';
import { Edge } from '../entities/edge.entity';
import { ExposureBackend } from '../entities/exposure-backend.entity';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { NetworkingErrorCode } from '../enums/networking-error-code.enum';
import { SYSTEM_EXPOSURE_SERVICE } from '../enums/system-exposure-service.enum';
import type { SshRelay } from '../types/ssh-relay.types';
import { waitForExposureActivation } from '../utils/exposure/exposure-activation-wait.util';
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

	async waitForActive(token: string): Promise<SshRelay> {
		const access = await this.validate(token);
		const exposure = await this.requestExposure(access);
		return waitForExposureActivation(
			this.wakes,
			exposure.id,
			() => this.findRelay(access, exposure),
			sshRelayNotReady
		);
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
	): Promise<SshRelay | null> {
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

function sshRelayNotReady(): GatewayTimeoutException {
	return new GatewayTimeoutException(
		apiError(
			NetworkingErrorCode.SSH_RELAY_NOT_READY,
			'The SSH relay did not start in time. Try again in a few seconds.'
		)
	);
}

function invalidSshAccess(): UnauthorizedException {
	return new UnauthorizedException(
		apiError(
			NetworkingErrorCode.SSH_ACCESS_INVALID,
			'The SSH access is invalid or expired. Create new SSH access for the sandbox.'
		)
	);
}
