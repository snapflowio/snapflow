/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Injectable } from '@nestjs/common';
import { registryHost } from '@snapflow/schemas/registry/utils/registry-url.util';
import { REGISTRY_API_VERSION_PATH } from '../../../common/constants/oci-registry.constants';
import { errorMessage } from '../../../common/utils/error/error.util';
import { OUTBOUND_GET_METHOD } from '../../../infra/outbound/constants/outbound.constants';
import { RegistryLoginFailedException } from '../../exceptions/registry-login-failed.exception';
import type { RegistryLogin } from '../../types/registry.types';
import { registryApiEndpoint } from '../../utils/registry-match.util';
import { EcrCredentialsService } from './ecr-credentials.service';
import { RegistryApiClient } from './registry-api-client.service';

@Injectable()
export class RegistryLoginService {
	constructor(
		private readonly client: RegistryApiClient,
		private readonly ecrCredentials: EcrCredentialsService
	) {}

	async verify(registry: RegistryLogin): Promise<void> {
		const host = registryHost(registry.registryUrl);
		const credentials =
			await this.ecrCredentials.resolveRegistryCredentials(registry);
		const status = await this.client
			.request(
				{
					url: `${registryApiEndpoint(registry.registryUrl)}${REGISTRY_API_VERSION_PATH}`,
					method: OUTBOUND_GET_METHOD,
				},
				credentials
			)
			.then((response) => response.status)
			.catch((error: unknown) => {
				throw new RegistryLoginFailedException(host, errorMessage(error));
			});
		if (status !== HttpStatus.OK) {
			throw new RegistryLoginFailedException(
				host,
				`the registry answered HTTP ${status}`
			);
		}
	}
}
