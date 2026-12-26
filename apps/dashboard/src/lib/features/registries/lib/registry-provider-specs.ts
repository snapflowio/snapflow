/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerRegistry } from '@snapflow/api-client';
import { DOCKER_HUB_URL } from '@snapflow/schemas/registry/constants/docker-hub.constants';
import { ecrRoleOf } from '@snapflow/schemas/registry/utils/ecr-role.util';
import { registryHost } from '@snapflow/schemas/registry/utils/registry-url.util';

const REGISTRY_PROVIDERS = [
	'generic',
	'dockerhub',
	'gcp',
	'ghcr',
	'ecr',
] as const;

export type RegistryProvider = (typeof REGISTRY_PROVIDERS)[number];

export interface RegistryProviderSpec {
	label: string;
	passwordHidden?: boolean;
	passwordLabel: string;
	passwordMultiline?: boolean;
	imagePrefixLabel?: string;
	url: string;
	urlHidden: boolean;
	username: string;
	usernameHidden?: boolean;
	usernameLabel: string;
}

export const REGISTRY_PROVIDER_SPECS: Record<
	RegistryProvider,
	RegistryProviderSpec
> = {
	dockerhub: {
		label: 'Docker Hub',
		url: DOCKER_HUB_URL,
		urlHidden: true,
		username: '',
		usernameLabel: 'Username',
		passwordLabel: 'Personal access token',
	},
	ecr: {
		label: 'Amazon ECR',
		url: '',
		urlHidden: false,
		username: '',
		usernameLabel: 'Role ARN',
		passwordLabel: 'Password',
		passwordHidden: true,
	},
	gcp: {
		label: 'Google Artifact',
		url: '',
		urlHidden: false,
		username: '_json_key',
		usernameHidden: true,
		usernameLabel: 'Username',
		passwordLabel: 'Service account JSON key',
		passwordMultiline: true,
		imagePrefixLabel: 'Google Cloud project ID',
	},
	generic: {
		label: 'Generic',
		url: '',
		urlHidden: false,
		username: '',
		usernameLabel: 'Username',
		passwordLabel: 'Password',
		imagePrefixLabel: 'Image prefix',
	},
	ghcr: {
		label: 'GitHub',
		url: 'ghcr.io',
		urlHidden: true,
		username: '',
		usernameLabel: 'GitHub username',
		passwordLabel: 'Personal access token',
	},
};

export const REGISTRY_PROVIDER_OPTIONS = REGISTRY_PROVIDERS.map((provider) => ({
	title: REGISTRY_PROVIDER_SPECS[provider].label,
	value: provider,
}));

export const DEFAULT_REGISTRY_PROVIDER: RegistryProvider = 'generic';

export function registryProviderOf(
	registry: Pick<ContainerRegistry, 'registryUrl' | 'username'>
): RegistryProvider {
	if (ecrRoleOf(registry)) return 'ecr';
	if (registry.username === REGISTRY_PROVIDER_SPECS.gcp.username) return 'gcp';
	const host = registryHost(registry.registryUrl);
	return (
		REGISTRY_PROVIDERS.find(
			(provider) => REGISTRY_PROVIDER_SPECS[provider].url === host
		) ?? DEFAULT_REGISTRY_PROVIDER
	);
}

export function registryUrlPlaceholder(provider: RegistryProvider): string {
	if (provider === 'ecr') return '123456789012.dkr.ecr.us-east-1.amazonaws.com';
	if (provider === 'gcp') return 'us-central1-docker.pkg.dev';
	return 'registry.example.com';
}

export function registryUsernamePlaceholder(
	provider: RegistryProvider
): string | undefined {
	return provider === 'ecr'
		? 'arn:aws:iam::123456789012:role/snapflow-ecr-puller'
		: undefined;
}
