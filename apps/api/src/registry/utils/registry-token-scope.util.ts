/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { registryHost } from '@snapflow/schemas/registry/utils/registry-url.util';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import {
	REGISTRY_REPOSITORY,
	type RegistryAction,
	type RegistrySubjectKind,
} from '../constants/registry-token.constants';

export type RegistryAccess = Readonly<{
	name: string;
	actions: readonly RegistryAction[];
}>;

export type RegistryGrant = Readonly<{
	subject: string;
	access: readonly RegistryAccess[];
	ttlSeconds: number;
}>;

const separator = REGISTRY_REPOSITORY.PATH_SEPARATOR;

export function registrySubject(kind: RegistrySubjectKind, id: string): string {
	return `${kind}:${id}`;
}

function referenceRepository(reference: string): string {
	return ImageReference.parse(reference).path;
}

export function repositoryAccess(
	reference: string,
	actions: readonly RegistryAction[]
): RegistryAccess {
	return { name: referenceRepository(reference), actions };
}

export function namespaceAccess(
	namespace: string,
	actions: readonly RegistryAction[]
): RegistryAccess {
	return {
		name: `${namespace}${separator}${REGISTRY_REPOSITORY.NAMESPACE_WILDCARD}`,
		actions,
	};
}

export function registryPushNamespace(organizationId: string): string {
	return `${REGISTRY_REPOSITORY.TRANSIENT_NAMESPACE}${separator}${organizationId}`;
}

export function dockerHubMirrorReference(
	registryUrl: string,
	image: ImageReference
): string {
	const version = image.toString().slice(image.name.length);
	return `${registryHost(registryUrl)}${separator}${REGISTRY_REPOSITORY.MIRROR_NAMESPACE}${separator}${image.path}${version}`;
}

const DOCKER_HUB_MIRROR_REFERENCE = new RegExp(
	String.raw`[^\s"']+${separator}${REGISTRY_REPOSITORY.MIRROR_NAMESPACE}${separator}`,
	'g'
);

export function withDockerHubReferences(message: string): string {
	return message.replace(DOCKER_HUB_MIRROR_REFERENCE, 'docker.io/');
}

export function isRegistryPushImage(
	imageName: string,
	registryUrl: string,
	organizationId: string
): boolean {
	return imageName.startsWith(
		`${registryHost(registryUrl)}${separator}${registryPushNamespace(organizationId)}${separator}`
	);
}

export function mergeRegistryAccess(
	entries: readonly RegistryAccess[]
): RegistryAccess[] {
	const merged = new Map<string, Set<RegistryAction>>();
	for (const entry of entries) {
		const actions = merged.get(entry.name) ?? new Set<RegistryAction>();
		for (const action of entry.actions) actions.add(action);
		merged.set(entry.name, actions);
	}
	return [...merged].map(([name, actions]) => ({
		name,
		actions: [...actions].sort(),
	}));
}
