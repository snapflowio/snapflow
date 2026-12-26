/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { Application } from '../../application/entities/application.entity';
import { Environment } from '../../environment/entities/environment.entity';
import { EnvironmentEnvCipher } from '../../environment/services/environment-env-cipher.service';
import { Project } from '../../project/entities/project.entity';
import { ProjectEnvCipher } from '../../project/services/project-env-cipher.service';
import { Service } from '../../service/entities/service.entity';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { secretReferences } from '../../service/utils/env/env-resolution.util';
import { normalizeSecretName } from '../utils/secret-name.util';

@Injectable()
export class ServiceSecretReferenceService {
	constructor(
		private readonly cipher: ServiceSecretCipher,
		private readonly projectEnvs: ProjectEnvCipher,
		private readonly environmentEnvs: EnvironmentEnvCipher
	) {}

	async usedBy(
		manager: EntityManager,
		organizationId: string,
		normalizedName: string
	): Promise<string[]> {
		const uses = (env: string) =>
			secretReferences(env).some(
				(name) => normalizeSecretName(name) === normalizedName
			);
		const owned = [
			{ organizationId },
			{ orderBy: { name: 'ASC', id: 'ASC' }, disableIdentityMap: true },
		] as const;
		const projects = await manager.find(Project, ...owned);
		const environments = await manager.find(Environment, ...owned);
		return [
			...projects
				.filter((project) => uses(this.projectEnvs.open(project)))
				.map(({ name }) => `project ${name}`),
			...environments
				.filter((environment) => uses(this.environmentEnvs.open(environment)))
				.map(
					({ name, projectId }) =>
						`environment ${name} of project ${projects.find(({ id }) => id === projectId)?.name ?? projectId}`
				),
			...(await this.referencingServices(manager, organizationId, uses)).map(
				(name) => `service ${name}`
			),
		];
	}

	private async referencingServices(
		manager: EntityManager,
		organizationId: string,
		uses: (env: string) => boolean
	): Promise<string[]> {
		const services = await manager.find(
			Service,
			{ organizationId },
			{
				fields: ['id', 'organizationId', 'name', 'encryptedEnv'],
				orderBy: { name: 'ASC', id: 'ASC' },
				disableIdentityMap: true,
			}
		);
		const applications = await manager.find(
			Application,
			{ service: { organizationId } },
			{
				fields: [
					'service',
					'encryptedBuildArgs',
					'encryptedBuildSecrets',
					'encryptedPreviewEnv',
					'encryptedPreviewBuildArgs',
					'encryptedPreviewBuildSecrets',
				],
				disableIdentityMap: true,
			}
		);
		const applicationById = new Map(
			applications.map((application) => [application.service.id, application])
		);
		return services
			.filter((service) => {
				const application = applicationById.get(service.id);
				const envelopes: [ServiceSecretField, string | null | undefined][] = [
					[ServiceSecretField.ENV, service.encryptedEnv],
					[ServiceSecretField.BUILD_ARGS, application?.encryptedBuildArgs],
					[
						ServiceSecretField.BUILD_SECRETS,
						application?.encryptedBuildSecrets,
					],
					[ServiceSecretField.PREVIEW_ENV, application?.encryptedPreviewEnv],
					[
						ServiceSecretField.PREVIEW_BUILD_ARGS,
						application?.encryptedPreviewBuildArgs,
					],
					[
						ServiceSecretField.PREVIEW_BUILD_SECRETS,
						application?.encryptedPreviewBuildSecrets,
					],
				];
				return envelopes.some(([field, envelope]) =>
					uses(this.cipher.open(service, field, envelope ?? null))
				);
			})
			.map(({ name }) => name);
	}
}
