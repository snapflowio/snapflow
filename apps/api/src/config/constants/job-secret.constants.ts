/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DeploymentEnvironment } from '../enums/deployment-environment.enum';
import type { ConfigurationInput } from '../types/configuration-input.types';
import { PRODUCTION_ONLY } from './deployment-environment.constants';

interface JobSecret {
	readonly name: keyof ConfigurationInput['values'];
	readonly requiredIn: readonly DeploymentEnvironment[];
}

export const JOB_SECRETS: readonly JobSecret[] = [
	{
		name: 'SETTLEMENT_RELAYER_PRIVATE_KEY',
		requiredIn: Object.values(DeploymentEnvironment),
	},
	{
		name: 'SETTLEMENT_POSTER_PRIVATE_KEY',
		requiredIn: Object.values(DeploymentEnvironment),
	},
	{ name: 'SANCTIONS_EU_TOKEN', requiredIn: PRODUCTION_ONLY },
];
