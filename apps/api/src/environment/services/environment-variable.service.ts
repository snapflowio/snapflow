/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { Project } from '../../project/entities/project.entity';
import { ProjectEnvCipher } from '../../project/services/project-env-cipher.service';
import { SecretValueService } from '../../secrets/services/secret-value.service';
import type { SharedEnvSources } from '../../service/utils/env/env-resolution.util';
import { Environment } from '../entities/environment.entity';
import { EnvironmentEnvCipher } from './environment-env-cipher.service';

export interface SharedVariables {
	shared: SharedEnvSources;
	secrets: ReadonlyMap<string, string>;
}

@Injectable()
export class EnvironmentVariableService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly projectCipher: ProjectEnvCipher,
		private readonly cipher: EnvironmentEnvCipher,
		private readonly secrets: SecretValueService
	) {}

	async load(
		organizationId: string,
		environmentId: string | undefined,
		usedSecrets: (shared: SharedEnvSources) => readonly string[]
	): Promise<SharedVariables> {
		const shared = await this.open(organizationId, environmentId);
		return {
			shared,
			secrets: await this.secrets.currentValues(
				organizationId,
				usedSecrets(shared)
			),
		};
	}

	private async open(
		organizationId: string,
		environmentId: string | undefined
	): Promise<SharedEnvSources> {
		if (!environmentId) return { project: '', environment: '' };
		const manager = this.entityManager.fork();
		const environment = await manager.findOneOrFail(Environment, {
			id: environmentId,
			organizationId,
		});
		const project = await manager.findOneOrFail(Project, {
			id: environment.projectId,
		});
		return {
			project: this.projectCipher.open(project),
			environment: this.cipher.open(environment),
		};
	}
}
