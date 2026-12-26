/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { RequestContext, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
	exposureAbuseHostnames,
	recordAbuseHostnames,
} from '../../../abuse/queries/abuse-hostname.query';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { WorkloadPersistenceEvents } from '../../../workload/constants/workload-persistence-events.constants';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../../workload/enums/workload-owner-kind.enum';
import { WorkloadPersistedEvent } from '../../../workload/events/workload-persisted.event';
import {
	EXPOSURE_TARGET_HOST,
	type ExposureTargetHost,
	SERVICE_TOOLBOX_PATH,
	SYSTEM_EXPOSURE_HOSTNAME_LABEL,
	SYSTEM_EXPOSURE_TARGET_PORT,
} from '../../constants/exposure.constants';
import { NETWORKING_LIMITS } from '../../constants/networking.constants';
import { Exposure } from '../../entities/exposure.entity';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { EXPOSURE_KIND } from '../../enums/exposure-kind.enum';
import { EXPOSURE_OBSERVED_STATE } from '../../enums/exposure-observed-state.enum';
import { EXPOSURE_VISIBILITY } from '../../enums/exposure-visibility.enum';
import { HTTP_UPSTREAM_PROTOCOL } from '../../enums/http-upstream-protocol.enum';
import { NETWORK_PROTOCOL } from '../../enums/network-protocol.enum';
import { PROXY_PROTOCOL } from '../../enums/proxy-protocol.enum';
import {
	SYSTEM_EXPOSURE_SERVICE,
	type SystemExposureService,
} from '../../enums/system-exposure-service.enum';
import { workloadIdsMissingSystemExposures } from '../../queries/system-exposure.query';
import type { ExposurePolicy } from '../../types/networking.types';
import { exposureOwner } from '../../utils/exposure/exposure-owner.util';
import {
	isSecurePublicOrigin,
	platformExposureHostname,
} from '../../utils/exposure/platform-exposure-url.util';
import { systemExposureTargetReference } from '../../utils/system-exposure/system-exposure-target.util';
import { ExposureReconciliationQueueService } from '../exposure/exposure-reconciliation-queue.service';

const SYSTEM_EXPOSURE_RECONCILIATION_BATCH_SIZE = 100;
const SSH_CONNECTION_LIMIT = 32;
const SSH_CONNECTIONS_PER_SOURCE = 8;
interface SystemExposureDefinition {
	service: SystemExposureService;
	protocol: typeof NETWORK_PROTOCOL.HTTP | typeof NETWORK_PROTOCOL.TCP;
	targetHost: ExposureTargetHost;
	policy: ExposurePolicy;
}

const ROOT_PATH = '/';

function httpSystemExposure(
	service: SystemExposureService,
	path = ROOT_PATH
): SystemExposureDefinition {
	return {
		service,
		protocol: NETWORK_PROTOCOL.HTTP,
		targetHost:
			service === SYSTEM_EXPOSURE_SERVICE.LOGS
				? EXPOSURE_TARGET_HOST.MACHINE_LOGS
				: EXPOSURE_TARGET_HOST.RUNTIME,
		policy: {
			protocol: NETWORK_PROTOCOL.HTTP,
			visibility: EXPOSURE_VISIBILITY.PROTECTED,
			path,
			stripPath: false,
			forceHttps: true,
			maxBodyBytes: NETWORKING_LIMITS.maximumHttpBodyBytes,
			readTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
			sendTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
			retries: 0,
			streaming: true,
			upstreamProtocol: HTTP_UPSTREAM_PROTOCOL.HTTP,
			allowedOrigins: [],
			allowCredentials: false,
			showBrowserWarning: false,
		},
	};
}

const DEVELOPER_SYSTEM_EXPOSURES: readonly SystemExposureDefinition[] = [
	httpSystemExposure(SYSTEM_EXPOSURE_SERVICE.TOOLBOX),
	httpSystemExposure(SYSTEM_EXPOSURE_SERVICE.LOGS),
	httpSystemExposure(SYSTEM_EXPOSURE_SERVICE.TERMINAL),
	httpSystemExposure(SYSTEM_EXPOSURE_SERVICE.DESKTOP),
	{
		service: SYSTEM_EXPOSURE_SERVICE.SSH,
		protocol: NETWORK_PROTOCOL.TCP,
		targetHost: EXPOSURE_TARGET_HOST.MACHINE_SSH_GATEWAY,
		policy: {
			protocol: NETWORK_PROTOCOL.TCP,
			proxyProtocol: PROXY_PROTOCOL.DISABLED,
			idleTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
			connectionLimit: SSH_CONNECTION_LIMIT,
			connectionsPerSource: SSH_CONNECTIONS_PER_SOURCE,
		},
	},
];

const SERVICE_SYSTEM_EXPOSURES: readonly SystemExposureDefinition[] = [
	httpSystemExposure(SYSTEM_EXPOSURE_SERVICE.TOOLBOX, SERVICE_TOOLBOX_PATH),
	httpSystemExposure(SYSTEM_EXPOSURE_SERVICE.LOGS),
	httpSystemExposure(SYSTEM_EXPOSURE_SERVICE.TERMINAL),
];

const SYSTEM_EXPOSURES: Readonly<
	Record<WorkloadOwnerKind, readonly SystemExposureDefinition[]>
> = {
	[WorkloadOwnerKind.SANDBOX]: DEVELOPER_SYSTEM_EXPOSURES,
	[WorkloadOwnerKind.SPOT_CHECK]: DEVELOPER_SYSTEM_EXPOSURES,
	[WorkloadOwnerKind.SERVICE]: SERVICE_SYSTEM_EXPOSURES,
	[WorkloadOwnerKind.PREVIEW]: [],
	[WorkloadOwnerKind.BUILD]: [],
};

const SYSTEM_EXPOSURE_COUNTS = Object.fromEntries(
	Object.entries(SYSTEM_EXPOSURES).map(([ownerKind, definitions]) => [
		ownerKind,
		definitions.length,
	])
);

@Injectable()
export class SystemExposureProvisionerService {
	private readonly logger = new Logger(SystemExposureProvisionerService.name);
	private readonly platformDomain: string;
	private readonly dashboardOrigin: string;
	private readonly forceHttps: boolean;

	constructor(
		private readonly entityManager: EntityManager,
		config: TypedConfigService,
		private readonly exposureQueue: ExposureReconciliationQueueService
	) {
		this.platformDomain = config
			.getOrThrow('networking.platformDomain')
			.toLowerCase();
		this.dashboardOrigin = new URL(config.getOrThrow('dashboardUrl')).origin;
		this.forceHttps = isSecurePublicOrigin(
			config.getOrThrow('networking.edgePublicOrigin')
		);
	}

	@OnEvent(WorkloadPersistenceEvents.CREATED)
	handleWorkloadPersisted(event: WorkloadPersistedEvent): Promise<void> {
		return this.ensure(event.manager, event.workload.id);
	}

	async reconcileMissing(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const workloadIds = await workloadIdsMissingSystemExposures(
				this.entityManager,
				{
					serviceCounts: SYSTEM_EXPOSURE_COUNTS,
					dashboardOrigin: this.dashboardOrigin,
					forceHttps: this.forceHttps,
					tcpConnectionsPerSource: SSH_CONNECTIONS_PER_SOURCE,
					limit: SYSTEM_EXPOSURE_RECONCILIATION_BATCH_SIZE,
				}
			);
			for (const workloadId of workloadIds) {
				try {
					await this.entityManager.transactional(
						(manager) => this.ensure(manager, workloadId),
						{ propagation: TransactionPropagation.REQUIRED }
					);
				} catch (error) {
					this.logger.warn(
						`System exposure provisioning failed for workload ${workloadId}: ${errorMessage(error)}`
					);
				}
			}
		});
	}

	private async ensure(
		manager: EntityManager,
		workloadId: string
	): Promise<void> {
		const workload = await manager.findOne(Workload, { id: workloadId });
		if (!workload || workload.desiredState === WorkloadDesiredState.DESTROYED) {
			return;
		}
		const definitions = SYSTEM_EXPOSURES[workload.ownerKind];
		const existing = await manager.find(Exposure, {
			workloadId,
			kind: EXPOSURE_KIND.SYSTEM,
		});
		const existingServices = new Set(
			existing.map((exposure) => exposure.systemService)
		);
		for (const exposure of existing) {
			await this.reconcileExisting(manager, exposure, definitions);
		}
		const missing = definitions.filter(
			(definition) => !existingServices.has(definition.service)
		);
		if (missing.length === 0) return;

		await this.createMissing(manager, workload, missing);
	}

	private async reconcileExisting(
		manager: EntityManager,
		exposure: Exposure,
		definitions: readonly SystemExposureDefinition[]
	): Promise<void> {
		if (exposure.desiredState === EXPOSURE_DESIRED_STATE.DELETED) return;
		const definition = definitions.find(
			(candidate) => candidate.service === exposure.systemService
		);
		if (!definition) return;
		const wasActive = exposure.desiredState === EXPOSURE_DESIRED_STATE.ACTIVE;
		const policy = this.policyFor(definition);
		const targetPort = SYSTEM_EXPOSURE_TARGET_PORT[definition.service];
		const targetReference = wasActive
			? systemExposureTargetReference(definition.service, exposure.workloadId)
			: null;
		if (
			exposure.targetPort === targetPort &&
			exposure.targetHost === definition.targetHost &&
			exposure.targetReference === targetReference &&
			isDeepStrictEqual(exposure.policy, policy)
		) {
			return;
		}
		exposure.targetPort = targetPort;
		exposure.targetHost = definition.targetHost;
		exposure.targetReference = targetReference;
		exposure.policy = policy;
		exposure.generation += 1;
		exposure.observedState = EXPOSURE_OBSERVED_STATE.PENDING;
		exposure.lastError = null;
		if (wasActive || exposure.desiredState === EXPOSURE_DESIRED_STATE.ACTIVE) {
			await this.exposureQueue.enqueue(
				manager,
				exposure.id,
				exposure.generation
			);
		}
	}

	private async createMissing(
		manager: EntityManager,
		workload: Workload,
		missing: readonly SystemExposureDefinition[]
	): Promise<void> {
		const workloadId = workload.id;
		const createdAt = await databaseNow(manager);
		const exposures = missing.map((definition) => {
			const platformHostname = this.platformHostname(workloadId, definition);
			return {
				id: randomUUID(),
				organizationId: workload.organizationId,
				...exposureOwner(workload),
				workloadId,
				name: definition.service,
				kind: EXPOSURE_KIND.SYSTEM,
				protocol: definition.protocol,
				visibility: EXPOSURE_VISIBILITY.PROTECTED,
				systemService: definition.service,
				targetHost: definition.targetHost,
				targetReference: null,
				targetPort: SYSTEM_EXPOSURE_TARGET_PORT[definition.service],
				policy: this.policyFor(definition),
				desiredState: EXPOSURE_DESIRED_STATE.DISABLED,
				observedState: EXPOSURE_OBSERVED_STATE.PENDING,
				generation: 1,
				platformHostname,
				dnsHostname: platformHostname,
				lastError: null,
				deletionRequestedAt: null,
				systemRequestedUntil: null,
				createdAt,
				updatedAt: createdAt,
			};
		});
		await manager
			.createQueryBuilder(Exposure)
			.insert(exposures)
			.onConflict()
			.ignore()
			.execute();
		const inserted = await manager.find(
			Exposure,
			{ id: { $in: exposures.map(({ id }) => id) } },
			{ fields: ['id', 'workloadId', 'organizationId', 'platformHostname'] }
		);
		await recordAbuseHostnames(
			manager,
			inserted.flatMap(exposureAbuseHostnames)
		);
	}

	private policyFor(definition: SystemExposureDefinition): ExposurePolicy {
		if (definition.policy.protocol !== NETWORK_PROTOCOL.HTTP) {
			return { ...definition.policy };
		}
		return {
			...definition.policy,
			allowedOrigins: [this.dashboardOrigin],
			allowCredentials: true,
			forceHttps: this.forceHttps,
		};
	}

	private platformHostname(
		workloadId: string,
		definition: SystemExposureDefinition
	): string | null {
		if (definition.protocol !== NETWORK_PROTOCOL.HTTP) return null;
		const platform = platformExposureHostname(
			SYSTEM_EXPOSURE_HOSTNAME_LABEL[definition.service],
			workloadId,
			this.platformDomain
		);
		if (platform.length > NETWORKING_LIMITS.maximumHostnameLength) {
			throw new Error('System exposure hostname exceeds the DNS limit');
		}
		return platform;
	}
}
