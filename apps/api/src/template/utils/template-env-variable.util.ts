/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateDeploymentEnvVariableDto } from '../dto/template-deployment.dto';
import type { TemplateDeploymentEnvVariable } from '../entities/template-deployment-env-variable.entity';
import type { TemplateRuntimeValues } from '../types/template-value-source.types';

export type TemplateEnvVariableRow = Pick<
	TemplateDeploymentEnvVariable,
	'name' | 'value' | 'secretId'
>;

export function templateEnvVariableDtos(
	rows: readonly TemplateEnvVariableRow[]
): TemplateDeploymentEnvVariableDto[] {
	return rows.map(({ name, value, secretId }) => ({
		name,
		secret: secretId !== null,
		value: secretId === null ? value : null,
	}));
}

export function withTemplateEnvVariables(
	runtime: TemplateRuntimeValues,
	rows: readonly TemplateEnvVariableRow[]
): TemplateRuntimeValues {
	const plain = rows.flatMap(({ name, value }) =>
		value === null ? [] : [[name, value] as const]
	);
	const secret = rows.flatMap(({ name, secretId }) =>
		secretId === null ? [] : [{ name, secretId }]
	);
	return {
		...runtime,
		env: { ...Object.fromEntries(plain), ...runtime.env },
		secretEnv: [...runtime.secretEnv, ...secret],
	};
}
