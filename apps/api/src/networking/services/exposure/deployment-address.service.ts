/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { fullJitterBackoffMilliseconds } from '../../../common/utils/concurrency/full-jitter-backoff.util';
import { apiError } from '../../../common/utils/error/api-error.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	NETWORKING_LIMITS,
	NETWORKING_RECONCILIATION,
	ORIGIN_HOSTNAME_PREFIX,
} from '../../constants/networking.constants';
import { DEPLOYMENT_ADDRESS } from '../../constants/public-port.constants';
import { DeploymentAddress } from '../../entities/deployment-address.entity';
import { Edge } from '../../entities/edge.entity';
import { Exposure } from '../../entities/exposure.entity';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { NETWORK_PROTOCOL } from '../../enums/network-protocol.enum';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';
import {
	findAddressesAwaitingDns,
	findRetiredAddresses,
} from '../../queries/deployment-address.query';
import { lockExposures } from '../../utils/network-lock.util';
import { EXPOSURE_NOT_FOUND } from '../../utils/networking-error.util';
import { ExposureManagedDnsService } from './exposure-managed-dns.service';
import { ExposureReconciliationQueueService } from './exposure-reconciliation-queue.service';

export type CreateDeploymentAddress = Readonly<{
	organizationId: string;
	exposureId: string;
	label: string;
}>;

function addressInvalid(message: string): BadRequestException {
	return new BadRequestException(
		apiError(NetworkingErrorCode.DEPLOYMENT_ADDRESS_INVALID, message)
	);
}

@Injectable()
export class DeploymentAddressService {
	private readonly logger = new Logger(DeploymentAddressService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly managedDns: ExposureManagedDnsService,
		private readonly exposureQueue: ExposureReconciliationQueueService
	) {}

	hostname(label: string): string {
		const domain = this.config
			.getOrThrow('networking.platformDomain')
			.toLowerCase();
		return `${label}.${domain}`;
	}

	async create(
		manager: EntityManager,
		input: CreateDeploymentAddress
	): Promise<DeploymentAddress> {
		const label = input.label.trim().toLowerCase();
		if (
			!DEPLOYMENT_ADDRESS.labelPattern.test(label) ||
			label.startsWith(ORIGIN_HOSTNAME_PREFIX)
		) {
			throw addressInvalid(
				'The address label must be 4 to 32 lowercase letters, digits or hyphens, start with a letter and end with a letter or digit.'
			);
		}
		const hostname = this.hostname(label);
		if (hostname.length > NETWORKING_LIMITS.maximumHostnameLength) {
			throw addressInvalid(
				'The address would be longer than DNS allows. Choose a shorter label.'
			);
		}
		const exposure = await manager.findOne(Exposure, {
			id: input.exposureId,
			organizationId: input.organizationId,
			desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
		});
		if (!exposure) throw new NotFoundException(EXPOSURE_NOT_FOUND);
		if (exposure.protocol === NETWORK_PROTOCOL.HTTP) {
			throw addressInvalid(
				'A deployment address points at a TCP or UDP exposure. HTTP exposures already have their own hostname.'
			);
		}
		if (
			(await manager.count(DeploymentAddress, { label })) > 0 ||
			(await manager.count(Edge, { publicHost: hostname })) > 0
		) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.DEPLOYMENT_ADDRESS_TAKEN,
					`The address ${hostname} is already in use. Choose another label.`
				)
			);
		}
		const now = await databaseNow(manager);
		const address = manager.create(DeploymentAddress, {
			id: randomUUID(),
			organizationId: input.organizationId,
			exposureId: exposure.id,
			label,
			dnsTargetHost: null,
			dnsActivatedAt: null,
			dnsAttempt: 0,
			dnsRetryAt: null,
			createdAt: now,
			updatedAt: now,
		});
		manager.persist(address);
		await manager.flush();
		return address;
	}

	async reconcileDns(): Promise<void> {
		const now = await databaseNow(this.entityManager);
		for (const address of await findAddressesAwaitingDns(
			this.entityManager,
			now
		)) {
			try {
				await this.managedDns.pointAddressAt(
					this.hostname(address.label),
					address.targetHost
				);
				await this.entityManager.nativeUpdate(
					DeploymentAddress,
					{ id: address.id, dnsAttempt: address.dnsAttempt },
					{
						dnsTargetHost: address.targetHost,
						dnsActivatedAt: await databaseNow(this.entityManager),
						dnsAttempt: 0,
						dnsRetryAt: null,
					}
				);
			} catch (error) {
				this.logger.warn(
					`Deployment address ${address.id} DNS activation failed: ${errorMessage(error)}`
				);
				await this.defer(address, now);
			}
		}
		for (const address of await findRetiredAddresses(this.entityManager, now)) {
			try {
				await this.managedDns.removeAddress(this.hostname(address.label));
				await this.retire(address.id, address.exposureId);
			} catch (error) {
				this.logger.warn(
					`Deployment address ${address.id} DNS removal failed: ${errorMessage(error)}`
				);
				await this.defer(address, now);
			}
		}
	}

	private async retire(addressId: string, exposureId: string): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const [exposure] = await lockExposures(manager, [exposureId]);
				await manager.nativeDelete(DeploymentAddress, { id: addressId });
				if (exposure) {
					await this.exposureQueue.enqueue(
						manager,
						exposure.id,
						exposure.generation
					);
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async defer(
		address: Readonly<{ id: string; dnsAttempt: number }>,
		now: Date
	): Promise<void> {
		const delay = fullJitterBackoffMilliseconds(address.dnsAttempt, {
			baseMilliseconds: NETWORKING_RECONCILIATION.baseRetryDelayMilliseconds,
			capMilliseconds: NETWORKING_RECONCILIATION.maximumRetryDelayMilliseconds,
		});
		await this.entityManager
			.nativeUpdate(
				DeploymentAddress,
				{ id: address.id, dnsAttempt: address.dnsAttempt },
				{
					dnsAttempt: address.dnsAttempt + 1,
					dnsRetryAt: addMilliseconds(now, delay),
				}
			)
			.catch((error: unknown) => {
				this.logger.warn(
					`DNS retry for deployment address ${address.id} could not be deferred; it retries on the next pass: ${errorMessage(error)}`
				);
			});
	}
}
