/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Application,
	ApplicationSourceType,
	BuildType,
	type SaveApplicationBuild,
} from '@snapflow/api-client';
import {
	buildPathField,
	buildTokenField,
} from '@snapflow/schemas/application/fields/build-setting.field';
import * as z from 'zod';

export const BUILD_TYPE_OPTIONS = [
	{
		value: BuildType.Railpack,
		label: 'Railpack',
		description: 'Detects the language and builds it. Recommended.',
	},
	{
		value: BuildType.Nixpacks,
		label: 'Nixpacks',
		description: 'Detects the language and builds it with Nix packages.',
	},
	{
		value: BuildType.HerokuBuildpacks,
		label: 'Heroku buildpacks',
		description: 'Detects the language and builds it the way Heroku does.',
	},
	{
		value: BuildType.PaketoBuildpacks,
		label: 'Paketo buildpacks',
		description: 'Detects the language and builds it with Paketo.',
	},
	{
		value: BuildType.Dockerfile,
		label: 'Dockerfile',
		description: 'Runs the Dockerfile in your source.',
	},
	{
		value: BuildType.Static,
		label: 'Static site',
		description: 'Serves the files as they are, without a build.',
	},
] as const;

export const applicationBuildFormSchema = z.object({
	buildType: z.enum(BuildType),
	dockerfile: buildPathField,
	dockerContextPath: buildPathField,
	dockerBuildStage: buildTokenField,
	publishDirectory: buildPathField,
	isStaticSpa: z.boolean(),
	cleanCache: z.boolean(),
});

type ApplicationBuildFormValues = z.input<typeof applicationBuildFormSchema>;

const DOCKERFILE_LOCATION_FIELDS = ['dockerfile', 'dockerContextPath'] as const;

const PUBLISHING_BUILD_TYPES: ReadonlySet<BuildType> = new Set([
	BuildType.Railpack,
	BuildType.Nixpacks,
	BuildType.Static,
]);

export function publishesDirectory(buildType: BuildType): boolean {
	return PUBLISHING_BUILD_TYPES.has(buildType);
}

export function unusedBuildFields(
	buildType: BuildType,
	inlineDockerfile: boolean
): (keyof ApplicationBuildFormValues)[] {
	if (buildType !== BuildType.Dockerfile) {
		return [
			...DOCKERFILE_LOCATION_FIELDS,
			'dockerBuildStage',
			...(publishesDirectory(buildType) ? [] : ['publishDirectory' as const]),
		];
	}
	return inlineDockerfile
		? [...DOCKERFILE_LOCATION_FIELDS, 'publishDirectory']
		: ['publishDirectory'];
}

export function builtFromDockerfile({
	sourceType,
	buildType,
}: Pick<Application, 'sourceType' | 'buildType'>): boolean {
	return (
		sourceType === ApplicationSourceType.Dockerfile ||
		buildType === BuildType.Dockerfile
	);
}

export function applicationBuildFormValues(
	application: Application
): ApplicationBuildFormValues {
	return {
		buildType: application.buildType,
		dockerfile: application.dockerfile ?? '',
		dockerContextPath: application.dockerContextPath ?? '',
		dockerBuildStage: application.dockerBuildStage ?? '',
		publishDirectory: application.publishDirectory ?? '',
		isStaticSpa: application.isStaticSpa,
		cleanCache: application.cleanCache,
	};
}

export function applicationBuildBody(
	values: ApplicationBuildFormValues
): SaveApplicationBuild {
	return {
		...values,
		dockerfile: values.dockerfile || null,
		dockerContextPath: values.dockerContextPath || null,
		dockerBuildStage: values.dockerBuildStage || null,
		publishDirectory: values.publishDirectory || null,
	};
}
