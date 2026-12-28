/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException, Injectable } from '@nestjs/common';
import { EnvVarAccessService } from '../../../auth/services/env-var-access.service';
import { AccessDeniedException } from '../../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import { apiError } from '../../../common/utils/error/api-error.util';
import { EnvironmentVariableService } from '../../../environment/services/environment-variable.service';
import {
	referencesEnvironment,
	resolveSharedReferences,
	usedSharedSecrets,
} from '../../../service/utils/env/env-resolution.util';
import type { CreateSandboxDto } from '../../dto/create-sandbox.dto';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';

export interface SandboxVariables {
	values: Record<string, string>;
	usesSecrets: boolean;
}

@Injectable()
export class SandboxVariableService {
	constructor(
		private readonly envVars: EnvVarAccessService,
		private readonly variables: EnvironmentVariableService
	) {}

	async resolve(
		authContext: OrganizationAuthContext,
		{ env = {}, environmentId }: CreateSandboxDto,
		secretsAllowed: boolean
	): Promise<SandboxVariables> {
		const usesEnvironment = referencesEnvironment(env);
		if (usesEnvironment) {
			if (!environmentId) {
				throw new BadRequestException(
					apiError(
						SandboxErrorCode.ENVIRONMENT_REQUIRED,
						'Only a sandbox in an environment can use variables of an environment or project. Send the environment ID, or remove these references from the environment variables.'
					)
				);
			}
			if (!(await this.envVars.canRead(authContext))) {
				throw new AccessDeniedException();
			}
		}
		const { secrets, shared } = await this.variables.load(
			authContext.organizationId,
			usesEnvironment ? environmentId : undefined,
			(loaded) => {
				const names = usedSharedSecrets(env, loaded);
				if (names.length > 0 && !secretsAllowed) {
					throw new AccessDeniedException();
				}
				return names;
			}
		);
		return {
			values: resolveSharedReferences(env, shared, secrets),
			usesSecrets: secrets.size > 0,
		};
	}
}
