/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { JOB_SECRETS } from './constants/job-secret.constants';
import { PROCESS_ROLE_TRAITS } from './constants/process-role.constants';
import type { ProcessRole } from './enums/process-role.enum';
import { processEnvironment } from './environment/namespaces/process.environment';
import { ENVIRONMENT_NAMESPACES } from './environment/registry.environment';
import {
	type EnvironmentRule,
	readEnvironment,
} from './environment/utils/read-environment.util';
import { createApplicationConfig } from './factories/application-config.factory';
import { createInfrastructureConfig } from './factories/infrastructure-config.factory';
import { createRuntimeConfig } from './factories/runtime-config.factory';

export function requireProcessRole({
	values,
}: Readonly<{
	values: Readonly<{ SNAPFLOW_PROCESS_ROLE?: ProcessRole }>;
}>): ProcessRole {
	const role = values.SNAPFLOW_PROCESS_ROLE;
	if (!role) {
		throw new Error(
			'SNAPFLOW_PROCESS_ROLE is required: Kubernetes and moon set it for every API process'
		);
	}
	return role;
}

const jobSecretIssues: EnvironmentRule = (profile, provided) => {
	const role = processEnvironment.schema.shape.SNAPFLOW_PROCESS_ROLE.safeParse(
		provided.SNAPFLOW_PROCESS_ROLE
	).data;
	if (!role || !PROCESS_ROLE_TRAITS[role].runsScheduledJobs) return [];
	return JOB_SECRETS.filter(
		({ name, requiredIn }) =>
			requiredIn.includes(profile.name) && provided[name] === undefined
	).map(
		({ name }) =>
			`${name} is required where scheduled jobs run (SNAPFLOW_PROCESS_ROLE=${role})`
	);
};

export function loadConfiguration(source: NodeJS.ProcessEnv = process.env) {
	const input = readEnvironment(source, ENVIRONMENT_NAMESPACES, [
		jobSecretIssues,
	]);
	const processRole = requireProcessRole(input);
	return {
		processRole,
		...createApplicationConfig(input),
		...createInfrastructureConfig(input),
		...createRuntimeConfig(input),
	};
}

export type Configuration = ReturnType<typeof loadConfiguration>;
