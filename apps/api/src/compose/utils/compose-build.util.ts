/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import { LATEST_IMAGE_TAG } from '@snapflow/schemas/registry/constants/image-reference.constants';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import type { ServiceBuildRequest } from '../../build/types/service-build.types';
import { ImageBuildKind } from '../../machine/enums/image-build-kind.enum';
import type { SealedEnv } from '../../service/utils/env/env-resolution.util';
import type {
	ComposeBuild,
	ComposeConfig,
	ComposeServiceConfig,
} from '../schemas/compose-config.schema';
import { gitBuildContext } from './compose-git-context.util';
import { openSecrets } from './compose-secret-env.util';

const OUTSIDE_SOURCE = /^\.\.(\/|$)/;
const SOURCE_ROOT_CONTEXT = '.';

export interface ContainerBuild {
	container: string;
	build: ComposeBuild;
}

export function containerBuilds(
	{ services }: ComposeConfig,
	hasRepository: boolean
): ContainerBuild[] {
	return Object.entries(services).flatMap(([container, { build }]) =>
		build &&
		(hasRepository || build.dockerfile_inline || gitBuildContext(build.context))
			? [{ container, build }]
			: []
	);
}

export function withReusedImages(
	{ services }: ComposeConfig,
	built: ReadonlyMap<string, string>
): ReadonlyMap<string, string> {
	const builtByTag = new Map(
		[...built].flatMap(([container, reference]) => {
			const tag = imageTag(services[container]);
			return tag ? [[tag, reference] as const] : [];
		})
	);
	const reused = Object.entries(services).flatMap(([container, service]) => {
		const tag = built.has(container) ? null : imageTag(service);
		const reference = tag && builtByTag.get(tag);
		return reference ? [[container, reference] as const] : [];
	});
	return new Map([...built, ...reused]);
}

function imageTag({ image }: ComposeServiceConfig): string | null {
	const reference = image ? ImageReference.tryParse(image) : null;
	return (
		reference &&
		`${reference.name}:${reference.manifestReference ?? LATEST_IMAGE_TAG}`
	);
}

export function buildDirectory(
	sourceRoot: string,
	{ context }: ComposeBuild
): string | null {
	const remote = gitBuildContext(context);
	if (remote) return remote.directory;
	if (!posix.isAbsolute(context)) return null;
	const directory = posix.relative(sourceRoot, context);
	return OUTSIDE_SOURCE.test(directory)
		? null
		: directory || SOURCE_ROOT_CONTEXT;
}

export function composeBuildDefinition(
	directory: string,
	build: ComposeBuild,
	buildSecrets: Readonly<Record<string, string>>,
	secrets: SealedEnv['secrets'],
	variables: Readonly<Record<string, string>>
): ServiceBuildRequest['definition'] {
	return {
		kind: ImageBuildKind.DOCKERFILE,
		directory,
		contextPath: directory,
		dockerfile: build.dockerfile_inline || undefined,
		dockerfilePath: build.dockerfile,
		target: build.target,
		singlePageApp: false,
		cleanCache: build.no_cache ?? false,
		variables: { ...variables },
		arguments: Object.fromEntries(
			Object.entries(build.args ?? {}).flatMap(([name, value]) =>
				value === null ? [] : [[name, openSecrets(value, secrets)]]
			)
		),
		secrets: Object.fromEntries(
			Object.entries(buildSecrets).map(([id, value]) => [
				id,
				openSecrets(value, secrets),
			])
		),
	};
}
