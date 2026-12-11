/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import {
	exposureAbuseHostnames,
	recordAbuseHostnames,
} from '../../../abuse/queries/abuse-hostname.query';
import { EXPOSURE_PROVISIONING_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { apiError } from '../../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SandboxService } from '../../../sandbox/services/sandbox/sandbox.service';
import { SettingsService } from '../../../settings/services/settings.service';
import {
	EXPOSURE_TARGET_HOST,
	PREVIEW_EXPOSURE,
} from '../../constants/exposure.constants';
import {
	NETWORKING_LIMITS,
	ORIGIN_HOSTNAME_PREFIX,
} from '../../constants/networking.constants';
import {
	type CreateExposureDto,
	type ExposureDto,
	toExposureDto,
} from '../../dto/exposure.dto';
import { Exposure } from '../../entities/exposure.entity';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import {
	EXPOSURE_KIND,
	type ExposureKind,
} from '../../enums/exposure-kind.enum';
import { EXPOSURE_OBSERVED_STATE } from '../../enums/exposure-observed-state.enum';
import { EXPOSURE_VISIBILITY } from '../../enums/exposure-visibility.enum';
import { HTTP_UPSTREAM_PROTOCOL } from '../../enums/http-upstream-protocol.enum';
import {
	NETWORK_PROTOCOL,
	type NetworkProtocol,
} from '../../enums/network-protocol.enum';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';
import {
	assertPublicIngressAllowed,
	normalizeExposurePolicy,
	reservesPublicPort,
} from '../../utils/exposure/exposure-policy.util';
import {
	isSecurePublicOrigin,
	platformExposureHostname,
} from '../../utils/exposure/platform-exposure-url.util';
import { assertUserExposureTargetPort } from '../../utils/exposure/user-exposure-target-port.util';
import {
	lockExposures,
	lockExposuresWhere,
} from '../../utils/network-lock.util';
import { ExposureReconciliationQueueService } from './exposure-reconciliation-queue.service';
import { PublicPortReservationService } from './public-port-reservation.service';

type NewUserExposure = Pick<
	Exposure,
	| 'organizationId'
	| 'name'
	| 'protocol'
	| 'visibility'
	| 'targetPort'
	| 'policy'
>;

function exposureConflict(error: unknown): unknown {
	if (!isUniqueViolation(error)) return error;
	return new ConflictException(
		apiError(
			NetworkingErrorCode.EXPOSURE_NAME_TAKEN,
			'An exposure with this name or hostname already exists. Choose another name.'
		)
	);
}

@Injectable()
export class ExposureProvisioningService {
	private readonly forceHttps: boolean;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService,
		private readonly configService: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly reconciliationQueue: ExposureReconciliationQueueService,
		private readonly reservations: PublicPortReservationService
	) {
		this.forceHttps = isSecurePublicOrigin(
			configService.getOrThrow('networking.edgePublicOrigin')
		);
	}

	async create(
		organizationId: string,
		sandboxId: string,
		input: CreateExposureDto,
		manager?: EntityManager,
		publicPort?: number
	): Promise<ExposureDto> {
		const [exposure] = await this.provision(
			organizationId,
			sandboxId,
			[input],
			false,
			manager,
			publicPort
		);
		return exposure;
	}

	async createPortBlock(
		organizationId: string,
		sandboxId: string,
		inputs: readonly CreateExposureDto[],
		manager?: EntityManager,
		publicPort?: number
	): Promise<ExposureDto[]> {
		return this.provision(
			organizationId,
			sandboxId,
			inputs,
			true,
			manager,
			publicPort
		);
	}

	private async provision(
		organizationId: string,
		sandboxId: string,
		inputs: readonly CreateExposureDto[],
		portBlock: boolean,
		manager?: EntityManager,
		publicPort?: number
	): Promise<ExposureDto[]> {
		const { publicIngressEnabled } = await this.settings.get();
		for (const input of inputs) {
			assertUserExposureTargetPort(input.targetPort);
			assertPublicIngressAllowed(input.policy, publicIngressEnabled);
		}
		try {
			const persist = async (entityManager: EntityManager) => {
				const sandbox = await this.sandboxService.findOneByIdOrName(
					sandboxId,
					organizationId,
					false,
					entityManager
				);
				await lockAdvisoryKey(
					entityManager,
					sandbox.id,
					EXPOSURE_PROVISIONING_LOCK_NAMESPACE
				);
				const exposures: Exposure[] = [];
				for (const input of inputs) {
					exposures.push(
						await this.insert(entityManager, sandbox.id, {
							organizationId,
							name: input.name.trim().toLowerCase(),
							protocol: input.policy.protocol,
							visibility:
								input.policy.protocol === NETWORK_PROTOCOL.HTTP
									? input.policy.visibility
									: null,
							targetPort: input.targetPort,
							policy: normalizeExposurePolicy(input.policy),
						})
					);
				}
				await this.reservePublicPorts(
					entityManager,
					organizationId,
					exposures,
					portBlock,
					publicPort
				);
				return exposures.map((exposure) => toExposureDto(exposure));
			};
			return await (manager
				? persist(manager)
				: this.entityManager.transactional(persist, {
						propagation: TransactionPropagation.REQUIRED,
					}));
		} catch (error: unknown) {
			throw exposureConflict(error);
		}
	}

	async repinPublicPort(
		manager: EntityManager,
		organizationId: string,
		exposureIds: readonly string[],
		publicPort: number
	): Promise<void> {
		const exposures = await lockExposures(manager, exposureIds, {
			organizationId,
			desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
		});
		await this.reservations.releaseAll(manager, exposureIds);
		await this.reservePublicPorts(
			manager,
			organizationId,
			exposures,
			exposures.length > 1,
			publicPort
		);
		for (const exposure of exposures) {
			exposure.generation += 1;
			exposure.observedState = EXPOSURE_OBSERVED_STATE.PENDING;
			exposure.lastError = null;
			await this.reconciliationQueue.enqueue(
				manager,
				exposure.id,
				exposure.generation
			);
		}
		await manager.flush();
	}

	private async reservePublicPorts(
		manager: EntityManager,
		organizationId: string,
		exposures: readonly Exposure[],
		portBlock: boolean,
		publicPort?: number
	): Promise<void> {
		const reserving = exposures.filter(reservesPublicPort);
		const exact = publicPort !== undefined;
		if (!portBlock) {
			for (const exposure of reserving) {
				await this.reservations.reserve(manager, {
					organizationId,
					exposureId: exposure.id,
					protocol: exposure.policy.protocol,
					preferredPort: publicPort ?? exposure.targetPort,
					exact,
				});
			}
			return;
		}
		if (reserving.length !== exposures.length) {
			throw new BadRequestException(
				apiError(
					NetworkingErrorCode.PUBLIC_PORT_BLOCK_INVALID,
					'Every exposure in a port block must be TCP or UDP and set reservePublicPort.'
				)
			);
		}
		const basePort = Math.min(...reserving.map(({ targetPort }) => targetPort));
		await this.reservations.reserveBlock(manager, {
			organizationId,
			preferredPort: publicPort ?? basePort,
			exact,
			members: reserving.map((exposure) => ({
				exposureId: exposure.id,
				protocol: exposure.policy.protocol,
				offset: exposure.targetPort - basePort,
			})),
		});
	}

	async ensurePreview(
		organizationId: string,
		sandboxId: string,
		targetPort: number
	): Promise<ExposureDto> {
		assertUserExposureTargetPort(targetPort);
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxId,
			organizationId
		);
		return this.entityManager
			.transactional(
				async (manager) => {
					await lockAdvisoryKey(
						manager,
						sandbox.id,
						EXPOSURE_PROVISIONING_LOCK_NAMESPACE
					);
					const [existing] = await lockExposuresWhere(manager, {
						organizationId,
						sandboxId: sandbox.id,
						protocol: NETWORK_PROTOCOL.HTTP,
						targetPort,
						systemService: null,
						desiredState: { $ne: EXPOSURE_DESIRED_STATE.DELETED },
					});
					if (existing) {
						if (existing.desiredState === EXPOSURE_DESIRED_STATE.DELETING) {
							throw new ConflictException(
								apiError(
									NetworkingErrorCode.EXPOSURE_DELETING,
									'The preview exposure of this sandbox is being deleted. Try again in a few seconds.'
								)
							);
						}
						return toExposureDto(existing);
					}

					const visibility = EXPOSURE_VISIBILITY.PROTECTED;
					const exposure = await this.insert(manager, sandbox.id, {
						organizationId,
						name: `${PREVIEW_EXPOSURE.namePrefix}-${targetPort}`,
						protocol: NETWORK_PROTOCOL.HTTP,
						visibility,
						targetPort,
						policy: {
							protocol: NETWORK_PROTOCOL.HTTP,
							visibility,
							path: PREVIEW_EXPOSURE.path,
							stripPath: false,
							forceHttps: this.forceHttps,
							maxBodyBytes: NETWORKING_LIMITS.maximumHttpBodyBytes,
							readTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
							sendTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
							retries: 0,
							streaming: true,
							upstreamProtocol: HTTP_UPSTREAM_PROTOCOL.HTTP,
							allowedOrigins: [],
							allowCredentials: false,
							showBrowserWarning: true,
						},
					});
					return toExposureDto(exposure);
				},
				{ propagation: TransactionPropagation.REQUIRED }
			)
			.catch((error: unknown) => {
				throw exposureConflict(error);
			});
	}

	private async insert(
		manager: EntityManager,
		sandboxId: string,
		fields: NewUserExposure
	): Promise<Exposure> {
		const count = await manager.count(Exposure, {
			sandboxId,
			systemService: null,
			desiredState: { $ne: EXPOSURE_DESIRED_STATE.DELETED },
		});
		if (count >= NETWORKING_LIMITS.maximumExposuresPerSandbox) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.EXPOSURE_LIMIT_REACHED,
					'The sandbox has reached its exposure limit. Delete an exposure you no longer need, then try again.'
				)
			);
		}
		const routingKey = randomBytes(NETWORKING_LIMITS.routingKeyBytes).toString(
			'hex'
		);
		const hostnames = this.platformHostnames(
			fields.protocol,
			sandboxId,
			fields.targetPort,
			routingKey
		);
		const now = await databaseNow(manager);
		const exposure = manager.create(Exposure, {
			...fields,
			id: randomUUID(),
			sandboxId,
			kind: this.kindFor(fields.protocol),
			systemService: null,
			targetHost: EXPOSURE_TARGET_HOST.RUNTIME,
			targetReference: null,
			desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
			observedState: EXPOSURE_OBSERVED_STATE.PENDING,
			generation: 1,
			routingKey,
			platformHostname: hostnames.platform,
			originHostname: hostnames.origin,
			lastError: null,
			deletionRequestedAt: null,
			managedDnsDeletedAt: null,
			dnsAttempt: 0,
			dnsRetryAt: null,
			systemRequestedUntil: null,
			createdAt: now,
			updatedAt: now,
		});
		manager.persist(exposure);
		await manager.flush();
		await recordAbuseHostnames(manager, exposureAbuseHostnames(exposure));
		await this.reconciliationQueue.enqueue(
			manager,
			exposure.id,
			exposure.generation
		);
		return exposure;
	}

	private kindFor(protocol: NetworkProtocol): ExposureKind {
		switch (protocol) {
			case NETWORK_PROTOCOL.HTTP:
				return EXPOSURE_KIND.HTTP;
			case NETWORK_PROTOCOL.TCP:
				return EXPOSURE_KIND.TCP;
			case NETWORK_PROTOCOL.UDP:
				return EXPOSURE_KIND.UDP;
		}
	}

	private platformHostnames(
		protocol: NetworkProtocol,
		sandboxId: string,
		targetPort: number,
		routingKey: string
	): { platform: string | null; origin: string | null } {
		if (protocol !== NETWORK_PROTOCOL.HTTP) {
			return { platform: null, origin: null };
		}
		const domain = this.configService
			.getOrThrow('networking.platformDomain')
			.toLowerCase();
		const platform = platformExposureHostname(targetPort, sandboxId, domain);
		const origin = `${ORIGIN_HOSTNAME_PREFIX}${routingKey}.${domain}`;
		if (
			platform.length > NETWORKING_LIMITS.maximumHostnameLength ||
			origin.length > NETWORKING_LIMITS.maximumHostnameLength
		) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.EXPOSURE_HOSTNAME_TOO_LONG,
					'The exposure hostname would be longer than DNS allows. Choose a shorter exposure or sandbox name.'
				)
			);
		}
		return { platform, origin };
	}
}
