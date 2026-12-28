/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerRegistry } from '@snapflow/api-client';
import {
	registryHostField,
	registryNameField,
} from '@snapflow/schemas/registry/schemas/registry-fields.schema';
import {
	ecrRegion,
	ecrRoleOf,
} from '@snapflow/schemas/registry/utils/ecr-role.util';
import { registryOrigin } from '@snapflow/schemas/registry/utils/registry-url.util';
import * as z from 'zod';
import {
	REGISTRY_PROVIDER_SPECS,
	type RegistryProvider,
} from './registry-provider-specs.ts';
import { platformRegistryUrlSchema } from './registry-validation.ts';

const ECR_HOST_MESSAGE =
	'Enter the address of your Amazon ECR registry, such as 123456789012.dkr.ecr.us-east-1.amazonaws.com';
const ECR_ROLE_MESSAGE =
	'Enter the ARN of an IAM role, such as arn:aws:iam::123456789012:role/snapflow-ecr-puller';
const PASSWORD_REQUIRED_MESSAGE =
	'Enter the registry password again when you change its URL.';

export type EditableRegistry = Pick<
	ContainerRegistry,
	'registryName' | 'imagePrefix' | 'registryUrl' | 'username'
>;

function registryFieldsSchema(provider: RegistryProvider) {
	const { usernameLabel } = REGISTRY_PROVIDER_SPECS[provider];
	return z.object({
		registryName: registryNameField,
		registryUrl: registryHostField,
		username: z.string().trim().min(1, `${usernameLabel} is required`),
		password: z.string().trim(),
		imagePrefix: z.string().trim(),
	});
}

export type RegistryValues = z.infer<ReturnType<typeof registryFieldsSchema>>;

function checkEcrRole(value: RegistryValues, context: z.RefinementCtx): void {
	if (ecrRoleOf(value)) return;
	const hostInvalid = ecrRegion(value.registryUrl) === null;
	context.addIssue({
		code: 'custom',
		path: [hostInvalid ? 'registryUrl' : 'username'],
		message: hostInvalid ? ECR_HOST_MESSAGE : ECR_ROLE_MESSAGE,
	});
}

export function newRegistrySchema(provider: RegistryProvider) {
	const { passwordHidden, passwordLabel } = REGISTRY_PROVIDER_SPECS[provider];
	const fields = registryFieldsSchema(provider);
	if (passwordHidden) return fields.superRefine(checkEcrRole);
	return fields.extend({
		password: z.string().trim().min(1, `${passwordLabel} is required`),
	});
}

export function savedRegistrySchema(
	registry: EditableRegistry,
	provider: RegistryProvider,
	platform: boolean
) {
	const fields = registryFieldsSchema(provider);
	if (REGISTRY_PROVIDER_SPECS[provider].passwordHidden) {
		return fields.superRefine(checkEcrRole);
	}
	const currentOrigin = registryOrigin(registry.registryUrl);
	return (
		platform
			? fields.extend({ registryUrl: platformRegistryUrlSchema })
			: fields
	).superRefine((value, context) => {
		if (value.password !== '') return;
		if (registryOrigin(value.registryUrl) === currentOrigin) return;
		if (!platform && ecrRoleOf(value)) return;
		context.addIssue({
			code: 'custom',
			path: ['password'],
			message: PASSWORD_REQUIRED_MESSAGE,
		});
	});
}

export function newRegistryValues(provider: RegistryProvider): RegistryValues {
	const { url, username } = REGISTRY_PROVIDER_SPECS[provider];
	return {
		registryName: '',
		registryUrl: url,
		username,
		password: '',
		imagePrefix: '',
	};
}

export function savedRegistryValues(
	registry: EditableRegistry
): RegistryValues {
	return {
		registryName: registry.registryName,
		registryUrl: registry.registryUrl,
		username: registry.username,
		password: '',
		imagePrefix: registry.imagePrefix ?? '',
	};
}
