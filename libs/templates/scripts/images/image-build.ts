/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as z from 'zod';
import {
	templateImageDirectory,
	templatePackageRoot,
} from '../../src/catalog-files.js';
import {
	TEMPLATE_JSON_INDENT,
	TEMPLATE_PACKAGE_LAYOUT,
} from '../../src/templates.constants.js';
import {
	BUILDKIT_METADATA_DIGEST_KEY,
	DOCKER_CONFIG_VARIABLE,
	IMAGE_DIGEST_PATTERN,
	IMAGE_LAYOUT_EXTENSION,
	IMAGE_METADATA_EXTENSION,
	IMAGE_OUTPUT_DIRECTORY,
	IMAGE_PLATFORM,
	type ImageOutcome,
	ISOLATED_DOCKER_CONFIG_PREFIX,
	LAUNCHER_BUILD_CONTEXT,
	TRIVY_SCAN,
	WORKSPACE_ROOT_FROM_PACKAGE,
} from './images.constants.js';
import { runCommand } from './run-command.js';

export const workspaceRoot = resolve(
	templatePackageRoot,
	WORKSPACE_ROOT_FROM_PACKAGE
);

const outputDirectory = join(workspaceRoot, IMAGE_OUTPUT_DIRECTORY);

const buildMetadataSchema = z.object({
	[BUILDKIT_METADATA_DIGEST_KEY]: z.string().regex(IMAGE_DIGEST_PATTERN),
});

export interface ImageResult {
	readonly id: string;
	readonly versionKey: string;
	readonly repository: string;
	readonly reference: string;
	readonly digest: string;
	readonly outcome: ImageOutcome;
}

export function imageLayoutPath(templateId: string): string {
	return join(outputDirectory, `${templateId}${IMAGE_LAYOUT_EXTENSION}`);
}

export interface BuildOptions {
	readonly output: string;
	readonly attest: boolean;
	readonly registryCredentials: boolean;
}

function launcherContextArguments(): string[] {
	const launcher = join(
		templatePackageRoot,
		TEMPLATE_PACKAGE_LAYOUT.sharedImagesDirectory,
		LAUNCHER_BUILD_CONTEXT.directory
	);
	if (!existsSync(launcher)) return [];
	const { name } = LAUNCHER_BUILD_CONTEXT;
	return [
		'--local',
		`${name}=${launcher}`,
		'--opt',
		`context:${name}=local:${name}`,
	];
}

async function runWithRegistryCredentials(
	registryCredentials: boolean,
	command: string,
	args: readonly string[]
): Promise<void> {
	if (registryCredentials) {
		await runCommand(command, args, workspaceRoot);
		return;
	}
	const isolatedConfig = await mkdtemp(
		join(tmpdir(), ISOLATED_DOCKER_CONFIG_PREFIX)
	);
	try {
		await runCommand(command, args, workspaceRoot, {
			[DOCKER_CONFIG_VARIABLE]: isolatedConfig,
		});
	} finally {
		await rm(isolatedConfig, { recursive: true });
	}
}

export async function buildTemplateImage(
	templateId: string,
	{ output, attest, registryCredentials }: BuildOptions
): Promise<string> {
	await mkdir(outputDirectory, { recursive: true });
	const context = templateImageDirectory(templateId);
	const metadataFile = join(
		outputDirectory,
		`${templateId}.buildkit${IMAGE_METADATA_EXTENSION}`
	);
	await runWithRegistryCredentials(registryCredentials, 'buildctl', [
		'build',
		'--frontend',
		'dockerfile.v0',
		'--local',
		`context=${context}`,
		'--local',
		`dockerfile=${context}`,
		...launcherContextArguments(),
		'--opt',
		`platform=${IMAGE_PLATFORM}`,
		...(attest
			? ['--opt', 'attest:sbom=', '--opt', 'attest:provenance=mode=max']
			: []),
		'--output',
		output,
		'--metadata-file',
		metadataFile,
	]);
	const metadata = buildMetadataSchema.parse(
		JSON.parse(await readFile(metadataFile, 'utf8'))
	);
	return metadata[BUILDKIT_METADATA_DIGEST_KEY];
}

export async function scanImage(
	target: readonly string[],
	registryCredentials: boolean
): Promise<void> {
	const scan = [
		'image',
		'--scanners',
		'vuln',
		'--severity',
		TRIVY_SCAN.severities,
		'--ignorefile',
		TRIVY_SCAN.ignoreFile,
	];
	await runWithRegistryCredentials(registryCredentials, 'trivy', [
		...scan,
		'--exit-code',
		'0',
		...target,
	]);
	await runWithRegistryCredentials(registryCredentials, 'trivy', [
		...scan,
		'--ignore-unfixed',
		'--exit-code',
		'1',
		'--quiet',
		...target,
	]);
}

export async function writeImageResult(result: ImageResult): Promise<void> {
	await mkdir(outputDirectory, { recursive: true });
	await writeFile(
		join(outputDirectory, `${result.id}${IMAGE_METADATA_EXTENSION}`),
		`${JSON.stringify(result, null, TEMPLATE_JSON_INDENT)}\n`
	);
	console.log(`${result.reference}@${result.digest}: ${result.outcome}`);
}
