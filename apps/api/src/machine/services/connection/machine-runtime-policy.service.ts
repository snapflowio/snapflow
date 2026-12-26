/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { SETTINGS_PROBLEM_CODE } from '../../../settings/constants/settings.constants';
import type { MachineRuntimePolicyDto } from '../../dto/machine-runtime-policy.dto';
import type { MachineSession } from '../../entities/machine-session.entity';
import { MachineConnectionCredentialService } from './machine-connection-credential.service';

@Injectable()
export class MachineRuntimePolicyService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly connectionCredentials: MachineConnectionCredentialService
	) {}

	forSession({
		machineId,
		generation,
	}: Pick<
		MachineSession,
		'machineId' | 'generation'
	>): MachineRuntimePolicyDto {
		const { guestRegistryUrl, serialConsoleEnabled } =
			this.config.get('machines');
		if (!guestRegistryUrl) {
			throw new ServiceUnavailableException({
				code: SETTINGS_PROBLEM_CODE.NOT_CONFIGURED,
				message: 'The platform has no machine guest registry configured yet',
			});
		}
		return {
			guestRegistryUrl,
			serialConsoleEnabled,
			connectionToken: this.connectionCredentials.token(machineId, generation),
		};
	}
}
