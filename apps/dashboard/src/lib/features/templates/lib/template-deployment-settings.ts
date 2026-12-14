/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	Template,
	TemplateDeployment,
	TemplateInputValues,
	TemplatePublicPorts,
	UpdateTemplateDeployment,
} from '@snapflow/api-client';
import { TEMPLATE_INPUT_VALUES_MODE } from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import * as z from 'zod';
import { addDeploymentNameIssue } from '#lib/features/templates/lib/template-deploy-form.ts';
import {
	defaultTemplateEnvValues,
	storedTemplateSecretNames,
	templateEnvChanged,
	templateEnvFieldsSchema,
	templateEnvIssues,
	toTemplateEnvRequest,
} from '#lib/features/templates/lib/template-env-variables.ts';
import {
	currentTemplateFormInputs,
	templateInputIssues,
	templateInputValues,
} from '#lib/features/templates/lib/template-input-values.ts';
import {
	defaultTemplatePublicPortValues,
	templatePublicPortIssues,
	toTemplatePublicPorts,
} from '#lib/features/templates/lib/template-public-ports.ts';

const settingsFieldsSchema = z
	.object({
		name: z.string(),
		inputs: z.record(z.string(), z.union([z.string(), z.boolean()])),
		publicPorts: z.record(z.string(), z.string()),
	})
	.extend(templateEnvFieldsSchema.shape);

export type DeploymentSettingsValues = z.output<typeof settingsFieldsSchema>;

type SettingsDeployment = Pick<
	TemplateDeployment,
	'name' | 'inputs' | 'env' | 'publicPorts'
>;

function updateOptions(deployment: SettingsDeployment) {
	return {
		mode: TEMPLATE_INPUT_VALUES_MODE.UPDATE,
		current: deployment.inputs,
	} as const;
}

function settingsInputs(
	template: Template,
	deployment: SettingsDeployment,
	values: DeploymentSettingsValues
): TemplateInputValues {
	return {
		...deployment.inputs,
		...templateInputValues(template, values.inputs),
	};
}

function samePublicPorts(
	left: TemplatePublicPorts,
	right: TemplatePublicPorts
): boolean {
	const leftNames = Object.keys(left);
	return (
		leftNames.length === Object.keys(right).length &&
		leftNames.every((name) => left[name] === right[name])
	);
}

export function deploymentSettingsSchema(
	template: Template,
	deployment: SettingsDeployment
) {
	return settingsFieldsSchema.superRefine((values, context) => {
		addDeploymentNameIssue(values.name, context);
		for (const issue of templateInputIssues(
			template,
			values.inputs,
			updateOptions(deployment)
		)) {
			context.addIssue({
				code: 'custom',
				path: ['inputs', issue.input],
				message: issue.message,
			});
		}
		for (const issue of templatePublicPortIssues(
			template,
			values.publicPorts,
			settingsInputs(template, deployment, values)
		)) {
			context.addIssue({
				code: 'custom',
				path: ['publicPorts', issue.exposure],
				message: issue.message,
			});
		}
		for (const issue of templateEnvIssues(
			template,
			values,
			storedTemplateSecretNames(deployment.env)
		)) {
			context.addIssue({
				code: 'custom',
				path: [issue.field],
				message: issue.message,
			});
		}
	});
}

export function defaultDeploymentSettingsValues(
	template: Template,
	deployment: SettingsDeployment
): DeploymentSettingsValues {
	return {
		name: deployment.name,
		inputs: currentTemplateFormInputs(template, deployment.inputs),
		publicPorts: defaultTemplatePublicPortValues(
			template,
			deployment.publicPorts
		),
		...defaultTemplateEnvValues(deployment.env),
	};
}

export function toUpdateTemplateDeployment(
	template: Template,
	deployment: SettingsDeployment,
	values: DeploymentSettingsValues
): UpdateTemplateDeployment | null {
	const name = values.name.trim();
	const inputs = templateInputValues(
		template,
		values.inputs,
		deployment.inputs
	);
	const publicPorts = toTemplatePublicPorts(
		template,
		values.publicPorts,
		settingsInputs(template, deployment, values)
	);
	const update: UpdateTemplateDeployment = {
		name: name === deployment.name ? undefined : name,
		inputs: Object.keys(inputs).length > 0 ? inputs : undefined,
		env: templateEnvChanged(values, deployment.env)
			? toTemplateEnvRequest(values)
			: undefined,
		publicPorts: samePublicPorts(publicPorts, deployment.publicPorts)
			? undefined
			: publicPorts,
	};
	return Object.values(update).every((field) => field === undefined)
		? null
		: update;
}
