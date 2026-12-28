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
	Logger,
	UnauthorizedException,
} from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { apiError } from '../../../common/utils/error/api-error.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { SYSTEM_EXPOSURE_LEASE } from '../../../networking/constants/exposure.constants';
import type { ExposureDto } from '../../../networking/dto/exposure.dto';
import type { MachineSshAccessDto } from '../../../networking/dto/ssh-relay.dto';
import { Edge } from '../../../networking/entities/edge.entity';
import { NetworkingErrorCode } from '../../../networking/enums/networking-error-code.enum';
import { SYSTEM_EXPOSURE_SERVICE } from '../../../networking/enums/system-exposure-service.enum';
import { SystemExposureLeaseService } from '../../../networking/services/system-exposure/system-exposure-lease.service';
import type { SshRelay } from '../../../networking/types/ssh-relay.types';
import { waitForExposureActivation } from '../../../networking/utils/exposure/exposure-activation-wait.util';
import { findLiveActiveBackend } from '../../../networking/utils/network-lock.util';
import { WorkloadActivityService } from '../../../workload/services/runtime/workload-activity.service';
import { SshAccessService, type ValidSshAccess } from './ssh-access.service';

@Injectable()
export class SshRelayService {
	private readonly logger = new Logger(SshRelayService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly accesses: SshAccessService,
		private readonly systemExposures: SystemExposureLeaseService,
		private readonly wakes: ControlWakeService,
		private readonly activity: WorkloadActivityService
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
		await this.recordConnection(access.sandbox.id);
		return {
			workloadId: access.sandbox.id,
			expiresAt: access.access.expiresAt.toISOString(),
		};
	}

	private async validate(token: string): Promise<ValidSshAccess> {
		const access = await this.accesses.validate(token);
		if (!access) throw invalidSshAccess();
		return access;
	}

	private async recordConnection(workloadId: string): Promise<void> {
		try {
			await this.activity.updateLastActivityAt(workloadId, new Date());
		} catch (error) {
			this.logger.warn(
				`Could not record SSH activity of sandbox ${workloadId}: ${errorMessage(error)}`
			);
		}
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
		const backend = await findLiveActiveBackend(manager, exposure, observedAt);
		if (!backend?.publicPort) return null;
		const edge = await manager.findOne(Edge, { id: backend.edgeId });
		const machine = await manager.findOne(Machine, { id: backend.machineId });
		if (!edge || !machine?.sshHostPublicKey) return null;
		return {
			workloadId: access.sandbox.id,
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
