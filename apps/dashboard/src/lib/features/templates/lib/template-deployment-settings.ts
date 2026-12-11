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
	UpdateTemplateDeployment,
} from '@snapflow/api-client';
import { TEMPLATE_INPUT_VALUES_MODE } from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import * as z from 'zod';
import { addDeploymentNameIssue } from '#lib/features/templates/lib/template-deploy-form.ts';
import {
	currentTemplateFormInputs,
	templateInputIssues,
	templateInputValues,
} from '#lib/features/templates/lib/template-input-values.ts';

const settingsFieldsSchema = z.object({
	name: z.string(),
	inputs: z.record(z.string(), z.union([z.string(), z.boolean()])),
});

export type DeploymentSettingsValues = z.output<typeof settingsFieldsSchema>;

type SettingsDeployment = Pick<TemplateDeployment, 'name' | 'inputs'>;

function updateOptions(deployment: SettingsDeployment) {
	return {
		mode: TEMPLATE_INPUT_VALUES_MODE.UPDATE,
		current: deployment.inputs,
	} as const;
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
	});
}

export function defaultDeploymentSettingsValues(
	template: Template,
	deployment: SettingsDeployment
): DeploymentSettingsValues {
	return {
		name: deployment.name,
		inputs: currentTemplateFormInputs(template, deployment.inputs),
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
	const update: UpdateTemplateDeployment = {
		name: name === deployment.name ? undefined : name,
		inputs: Object.keys(inputs).length > 0 ? inputs : undefined,
	};
	return update.name === undefined && update.inputs === undefined
		? null
		: update;
}
