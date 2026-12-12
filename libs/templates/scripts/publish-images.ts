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

import { rm } from 'node:fs/promises';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { TEMPLATE_IMAGE_KIND } from '@snapflow/schemas/template/enums/template-image-kind.enum';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import * as z from 'zod';
import { readTemplateBuildContext } from '../src/catalog-files.js';
import { parseTemplateCatalog, templateSources } from '../src/index.js';
import { computeTemplateVersionKey } from '../src/version-key.js';
import {
	buildTemplateImage,
	type ImageResult,
	imageLayoutPath,
	scanImage,
	workspaceRoot,
	writeImageResult,
} from './images/image-build.js';
import {
	IMAGE_COMMAND,
	IMAGE_OUTCOME,
	IMAGE_REPOSITORY_VARIABLE,
	type ImageCommand,
} from './images/images.constants.js';
import {
	findPublishedDigest,
	parseImageRepository,
} from './images/registry-manifest.js';
import { runCommand } from './images/run-command.js';

const IMAGE_OUTPUT_OPTIONS = 'oci-mediatypes=true,compression=zstd';

type TemplateImage = Omit<ImageResult, 'digest' | 'outcome'>;

async function templateImage(
	manifest: TemplateManifest,
	repository: string
): Promise<TemplateImage> {
	const versionKey = await computeTemplateVersionKey(
		manifest,
		await readTemplateBuildContext(manifest)
	);
	const imageRepository = `${repository}/${manifest.id}`;
	return {
		id: manifest.id,
		versionKey,
		repository: imageRepository,
		reference: `${imageRepository}:${versionKey}`,
	};
}

async function buildAndScan(image: TemplateImage): Promise<ImageResult> {
	const layout = imageLayoutPath(image.id);
	await rm(layout, { recursive: true, force: true });
	const digest = await buildTemplateImage(image.id, {
		output: `type=oci,dest=${layout},tar=false,name=${image.reference},${IMAGE_OUTPUT_OPTIONS}`,
		attest: false,
		registryCredentials: false,
	});
	await scanImage(['--input', layout], false);
	return { ...image, digest, outcome: IMAGE_OUTCOME.BUILT };
}

async function publish(image: TemplateImage): Promise<ImageResult> {
	const published = await findPublishedDigest(
		image.repository,
		image.versionKey
	);
	if (published) {
		return {
			...image,
			digest: published,
			outcome: IMAGE_OUTCOME.ALREADY_PUBLISHED,
		};
	}
	const digest = await buildTemplateImage(image.id, {
		output: `type=image,name=${image.repository},push-by-digest=true,push=true,${IMAGE_OUTPUT_OPTIONS}`,
		attest: true,
		registryCredentials: true,
	});
	const pinned = `${image.repository}@${digest}`;
	await scanImage([pinned], true);
	await runCommand(
		'docker',
		['buildx', 'imagetools', 'create', '--tag', image.reference, pinned],
		workspaceRoot
	);
	const tagged = await findPublishedDigest(image.repository, image.versionKey);
	if (tagged !== digest) {
		throw new Error(
			`${image.reference} points at ${tagged ?? 'nothing'} instead of the scanned ${digest}`
		);
	}
	return { ...image, digest, outcome: IMAGE_OUTCOME.PUSHED };
}

async function devPublish(image: TemplateImage): Promise<ImageResult> {
	const digest = await buildTemplateImage(image.id, {
		output: `type=image,name=${image.reference},push=true,registry.insecure=true,${IMAGE_OUTPUT_OPTIONS}`,
		attest: false,
		registryCredentials: false,
	});
	return { ...image, digest, outcome: IMAGE_OUTCOME.PUSHED };
}

const runners: Record<
	ImageCommand,
	(image: TemplateImage) => Promise<ImageResult>
> = {
	[IMAGE_COMMAND.IMAGE]: buildAndScan,
	[IMAGE_COMMAND.PUBLISH]: publish,
	[IMAGE_COMMAND.DEV_PUBLISH]: devPublish,
};

function selectBuildTemplates(ids: readonly string[]): TemplateManifest[] {
	const buildTemplates = parseTemplateCatalog(templateSources).filter(
		(manifest) => manifest.image.kind === TEMPLATE_IMAGE_KIND.BUILD
	);
	if (ids.length === 0) return buildTemplates;
	return ids.map((id) => {
		const manifest = buildTemplates.find((template) => template.id === id);
		if (!manifest) {
			throw new Error(
				`"${id}" is not a build template; only image.kind "build" templates have an image to build`
			);
		}
		return manifest;
	});
}

const { positionals } = parseArgs({ allowPositionals: true });
const [command, ...ids] = positionals;
const run = runners[z.enum(IMAGE_COMMAND).parse(command)];
const repository = process.env[IMAGE_REPOSITORY_VARIABLE];
if (!repository) {
	throw new Error(
		`Set ${IMAGE_REPOSITORY_VARIABLE} to the image repository, for example ghcr.io/snapflowio/templates`
	);
}
parseImageRepository(repository);
const manifests = selectBuildTemplates(ids);
if (manifests.length === 0) console.log('No build templates to process');
for (const manifest of manifests) {
	await writeImageResult(await run(await templateImage(manifest, repository)));
}
