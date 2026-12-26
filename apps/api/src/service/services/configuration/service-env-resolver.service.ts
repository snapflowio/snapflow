/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { EnvironmentVariableService } from '../../../environment/services/environment-variable.service';
import type { Service } from '../../entities/service.entity';
import {
	type EnvSources,
	type EnvValues,
	inspectServiceEnv,
	resolveServiceEnv,
	type SealedEnv,
	sealSecretValues,
	usedSecrets,
} from '../../utils/env/env-resolution.util';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from './service-secret-cipher.service';

@Injectable()
export class ServiceEnvResolver {
	constructor(
		private readonly variables: EnvironmentVariableService,
		private readonly serviceCipher: ServiceSecretCipher
	) {}

	async resolve(service: Service): Promise<Record<string, string>> {
		const { sources, secrets } = await this.load(service);
		return resolveServiceEnv(sources, secrets);
	}

	async resolveSealed(service: Service): Promise<SealedEnv> {
		const { sources, secrets } = await this.load(service);
		return sealSecretValues(sources, secrets);
	}

	async resolveText(
		service: Service,
		text: string,
		provided: EnvValues = {}
	): Promise<Record<string, string>> {
		if (!text) return {};
		const { sources, secrets } = await this.load(service, text, provided);
		return resolveServiceEnv(sources, secrets);
	}

	async inspect(
		service: Service,
		text?: string
	): Promise<ReadonlyMap<string, unknown>> {
		const { sources, secrets } = await this.load(service, text);
		return new Map(
			[...inspectServiceEnv(sources, secrets)].map(([key, resolution]) => [
				key,
				'value' in resolution ? resolution.value : resolution,
			])
		);
	}

	private async load(
		service: Service,
		text = this.serviceCipher.open(
			service,
			ServiceSecretField.ENV,
			service.encryptedEnv
		),
		provided: EnvValues = {}
	): Promise<{
		sources: EnvSources;
		secrets: ReadonlyMap<string, string>;
	}> {
		const own = { service: text, provided };
		const { secrets, shared } = await this.variables.load(
			service.organizationId,
			service.environmentId,
			(loaded) => usedSecrets({ ...loaded, ...own })
		);
		return { sources: { ...shared, ...own }, secrets };
	}
}
