/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, raw } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	type PrepareComposeResult,
	prepareComposeResultSchema,
} from '../../machine/dto/contract/prepare-compose.dto';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { COMPOSE_PROBLEMS } from '../constants/compose-message.constants';
import { Compose } from '../entities/compose.entity';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';
import {
	type ComposeConfig,
	composeConfigSchema,
	parseComposeConfig,
} from '../schemas/compose-config.schema';
import type { ComposeProject } from '../types/compose-project.types';

@Injectable()
export class ComposeProjectStore {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: ServiceSecretCipher
	) {}

	async begin(
		manager: EntityManager,
		composeId: string,
		deploymentId: string,
		jobId: string
	): Promise<void> {
		await manager.nativeUpdate(
			Compose,
			{ service: composeId },
			{
				preparationDeploymentId: deploymentId,
				preparationJobId: jobId,
				encryptedPrepared: null,
			}
		);
	}

	async preparationJobId(
		composeId: string,
		deploymentId: string
	): Promise<string | null> {
		const compose = await this.entityManager.fork().findOne(Compose, {
			service: composeId,
			preparationDeploymentId: deploymentId,
		});
		return compose?.preparationJobId ?? null;
	}

	async savePrepared(
		composeId: string,
		jobId: string,
		result: PrepareComposeResult
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const compose = await manager.findOne(
				Compose,
				{ service: composeId, preparationJobId: jobId },
				{ populate: ['service'], lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!compose) return;
			compose.encryptedPrepared = this.cipher.seal(
				compose.service,
				ServiceSecretField.COMPOSE_NORMALIZED,
				JSON.stringify(result)
			);
		});
	}

	async findPrepared(
		composeId: string,
		deploymentId: string
	): Promise<PrepareComposeResult | null> {
		const compose = await this.entityManager
			.fork()
			.findOne(
				Compose,
				{ service: composeId, preparationDeploymentId: deploymentId },
				{ populate: ['service'] }
			);
		return compose && this.result(compose, compose.encryptedPrepared);
	}

	async preparedConfig(
		composeId: string,
		deploymentId: string
	): Promise<ComposeConfig> {
		const prepared = await this.findPrepared(composeId, deploymentId);
		if (!prepared) throw COMPOSE_ERRORS.preparationFailed(null);
		return openComposeProject(prepared).config;
	}

	async markDeployed(composeId: string, deploymentId: string): Promise<void> {
		await this.entityManager
			.fork()
			.nativeUpdate(
				Compose,
				{ service: composeId, preparationDeploymentId: deploymentId },
				{ encryptedLastDeployed: raw('??', ['encryptedPrepared']) }
			);
	}

	async deployed(composeId: string): Promise<ComposeProject | null> {
		const compose = await this.entityManager
			.fork()
			.findOneOrFail(
				Compose,
				{ service: composeId },
				{ populate: ['service'] }
			);
		const deployed = this.result(compose, compose.encryptedLastDeployed);
		return deployed && openComposeProject(deployed);
	}

	private result(
		{ service }: Compose,
		envelope: string | null
	): PrepareComposeResult | null {
		const opened = this.cipher.open(
			service,
			ServiceSecretField.COMPOSE_NORMALIZED,
			envelope
		);
		return opened ? prepareComposeResultSchema.parse(JSON.parse(opened)) : null;
	}
}

export function openComposeProject({
	config,
	sourceRoot,
	sources,
	filesImage,
	warnings,
}: PrepareComposeResult): ComposeProject {
	const parsed = composeConfigSchema.safeParse(parseComposeConfig(config));
	if (!parsed.success) {
		throw COMPOSE_ERRORS.fileInvalid(
			parsed.error.issues.map(({ path, message }) =>
				COMPOSE_PROBLEMS.setting(path.map(String).join('.'), message)
			)
		);
	}
	return {
		config: parsed.data,
		sourceRoot,
		sources,
		filesImageDigest: filesImage?.hash,
		warnings,
	};
}
