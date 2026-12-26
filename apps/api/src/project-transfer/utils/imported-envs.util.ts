/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type {
	ImportedProject,
	ImportedService,
} from '../dto/project-bundle.dto';

function serviceEnvs({
	configuration,
}: ImportedService): (string | undefined)[] {
	switch (configuration.kind) {
		case ServiceKind.APPLICATION: {
			const { environment } = configuration;
			return [
				environment.env,
				environment.buildArgs,
				environment.buildSecrets,
				environment.previewEnv,
				environment.previewBuildArgs,
				environment.previewBuildSecrets,
			];
		}
		case ServiceKind.COMPOSE:
			return [configuration.environment.env];
		case ServiceKind.DATABASE:
			return [configuration.env];
	}
}

export function importedEnvs({
	project,
	environments,
}: ImportedProject): (string | undefined)[] {
	return [
		project.env,
		...environments.flatMap(({ env, services }) => [
			env,
			...services.flatMap(serviceEnvs),
		]),
	];
}
