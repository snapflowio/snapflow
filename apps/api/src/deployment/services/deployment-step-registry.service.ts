/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { DEPLOYMENT_HANDLER_KEY_SEPARATOR } from '../constants/deployment.constants';
import { DeploymentHandler } from '../decorators/deployment-handler.decorator';
import type { Deployment } from '../entities/deployment.entity';
import { serviceKindOf } from '../queries/deployment-service.query';
import type {
	DeploymentHandlerTarget,
	DeploymentStepHandler,
} from '../types/deployment-handler.types';

type DeploymentOwnership = Pick<Deployment, 'ownerKind' | 'serviceId'>;

function handlerKey(target: DeploymentHandlerTarget): string {
	return [target.ownerKind, target.serviceKind].join(
		DEPLOYMENT_HANDLER_KEY_SEPARATOR
	);
}

function describeTarget(target: DeploymentHandlerTarget): string {
	return target.serviceKind
		? `${target.serviceKind} services`
		: `${target.ownerKind} owners`;
}

@Injectable()
export class DeploymentStepRegistry implements OnModuleInit {
	private readonly handlers = new Map<string, DeploymentStepHandler>();

	constructor(private readonly discovery: DiscoveryService) {}

	onModuleInit(): void {
		const wrappers = this.discovery.getProviders({
			metadataKey: DeploymentHandler.KEY,
		});
		for (const { instance } of wrappers) {
			const handler: DeploymentStepHandler = instance;
			for (const target of handler.targets) {
				const key = handlerKey(target);
				if (this.handlers.has(key)) {
					throw new Error(
						`Deployments of ${describeTarget(target)} have more than one handler`
					);
				}
				this.handlers.set(key, handler);
			}
		}
	}

	async resolve(
		manager: EntityManager,
		deployment: DeploymentOwnership
	): Promise<DeploymentStepHandler> {
		const target = await this.targetOf(manager, deployment);
		const handler = this.handlers.get(handlerKey(target));
		if (!handler) {
			throw new Error(
				`No deployment handler is registered for ${describeTarget(target)}, so this deployment cannot run. This kind of service cannot be deployed yet.`
			);
		}
		return handler;
	}

	private async targetOf(
		manager: EntityManager,
		deployment: DeploymentOwnership
	): Promise<DeploymentHandlerTarget> {
		const serviceKind =
			deployment.ownerKind === DeploymentOwnerKind.SERVICE &&
			deployment.serviceId
				? await serviceKindOf(manager, deployment.serviceId)
				: null;
		return { ownerKind: deployment.ownerKind, serviceKind };
	}
}
