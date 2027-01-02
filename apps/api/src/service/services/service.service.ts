/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { Environment } from '../../environment/entities/environment.entity';
import { EnvironmentNotFoundException } from '../../environment/exceptions/environment-not-found.exception';
import { EnvironmentService } from '../../environment/services/environment.service';
import {
	changeDeployTarget,
	type DeployTargetChange,
} from '../../environment/utils/deploy-target.util';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type ProjectScope,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import { Service } from '../entities/service.entity';
import { SERVICE_CONFLICTS } from '../exceptions/service-conflict.exception';
import { ServiceNotFoundException } from '../exceptions/service-not-found.exception';
import { newRefreshToken } from '../utils/refresh-token.util';
import {
	serviceCreatedWebhook,
	serviceUpdatedWebhook,
} from '../utils/service-webhook.util';
import { ServiceEnvironmentNetworkService } from './configuration/service-environment-network.service';
import { ServiceDataVolumeService } from './data/service-data-volume.service';

export interface ServiceCreationTarget {
	environment: Environment;
	appName: string;
	createdBy: string;
}

export interface ServiceCreation extends ServiceCreationTarget {
	kind: ServiceKind;
	name: string;
	description: string | null;
}

export interface ServiceMove {
	service: Service;
	moved: boolean;
}

@Injectable()
export class ServiceService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly environments: EnvironmentService,
		private readonly memberAccess: MemberAccessService,
		private readonly network: ServiceEnvironmentNetworkService,
		private readonly dataVolumes: ServiceDataVolumeService
	) {}

	findOne(organizationId: string, serviceId: string): Promise<Service> {
		return this.require(this.entityManager, organizationId, serviceId);
	}

	async require(
		manager: EntityManager,
		organizationId: string,
		serviceId: string,
		lockMode?: LockMode
	): Promise<Service> {
		const service = await manager.findOne(
			Service,
			{ id: serviceId, organizationId },
			lockMode ? { lockMode } : {}
		);
		if (!service) throw new ServiceNotFoundException();
		return service;
	}

	async create(
		manager: EntityManager,
		creation: ServiceCreation
	): Promise<Service> {
		const { environment, appName } = creation;
		await this.assertNameFree(manager, environment.id, creation.name);
		const taken = await manager.findOne(
			Service,
			{ appName },
			{ fields: ['id'] }
		);
		if (taken) throw SERVICE_CONFLICTS.appNameTaken();
		const service = manager.create(Service, {
			id: randomUUID(),
			organizationId: environment.organizationId,
			environmentId: environment.id,
			kind: creation.kind,
			name: creation.name,
			appName,
			description: creation.description,
			refreshToken: newRefreshToken(),
			createdBy: creation.createdBy,
		});
		await manager.flush();
		await publishWebhook(manager, serviceCreatedWebhook(service));
		await this.memberAccess.grantCreator(manager, {
			organizationId: environment.organizationId,
			userId: creation.createdBy,
			projectId: environment.projectId,
			environmentId: environment.id,
			serviceId: service.id,
		});
		return service;
	}

	async move(
		manager: EntityManager,
		organizationId: string,
		serviceId: string,
		environmentId: string,
		userId: string,
		scope: ProjectScope
	): Promise<ServiceMove> {
		const service = await this.require(
			manager,
			organizationId,
			serviceId,
			LockMode.PESSIMISTIC_WRITE
		);
		const target = await this.environments.require(
			manager,
			organizationId,
			environmentId
		);
		if (
			!scopeAllows(scope, {
				projectId: target.projectId,
				environmentId: target.id,
			})
		) {
			throw new EnvironmentNotFoundException();
		}
		if (target.id === service.environmentId) {
			return { service, moved: false };
		}
		await this.assertNameFree(manager, target.id, service.name);
		const source = await this.environments.require(
			manager,
			organizationId,
			service.environmentId
		);
		service.environmentId = target.id;
		await manager.flush();
		await this.memberAccess.followServiceMove(manager, {
			organizationId,
			userId,
			serviceId: service.id,
			sourceProjectId: source.projectId,
			projectId: target.projectId,
			environmentId: target.id,
		});
		await this.dataVolumes.followService(manager, service);
		await this.network.reconcile(manager, service.id);
		await publishWebhook(manager, serviceUpdatedWebhook(service));
		return { service, moved: true };
	}

	async rename(
		manager: EntityManager,
		service: Service,
		name: string
	): Promise<void> {
		await this.assertNameFree(manager, service.environmentId, name);
		service.name = name;
	}

	async applyDeployTarget(
		manager: EntityManager,
		service: Service,
		change: DeployTargetChange
	): Promise<void> {
		const next = await changeDeployTarget(
			manager,
			service.organizationId,
			{
				deployTarget: service.deployTargetOverride,
				machineId: service.machineId,
				acceptsContainerIsolation: service.acceptsContainerIsolation,
			},
			change
		);
		service.deployTargetOverride = next.deployTarget;
		service.machineId = next.machineId;
		service.acceptsContainerIsolation = next.acceptsContainerIsolation;
	}

	private async assertNameFree(
		manager: EntityManager,
		environmentId: string,
		name: string
	): Promise<void> {
		const existing = await manager.findOne(
			Service,
			{ environmentId, name },
			{ fields: ['id'] }
		);
		if (existing) throw SERVICE_CONFLICTS.nameTaken();
	}
}
