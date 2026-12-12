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
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { TEMPLATE_IMAGE_KIND } from '@snapflow/schemas/template/enums/template-image-kind.enum';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import { TEMPLATE_PACKAGE_LAYOUT } from './templates.constants.js';
import type { TemplateBuildContextFile } from './version-key.js';

const POSIX_SEPARATOR = '/';

export const templatePackageRoot = resolve(import.meta.dirname, '..');

export const templateCatalogDirectory = join(
	templatePackageRoot,
	TEMPLATE_PACKAGE_LAYOUT.catalogDirectory
);

export function templateDirectory(templateId: string): string {
	return join(templateCatalogDirectory, templateId);
}

export function templateImageDirectory(templateId: string): string {
	return join(
		templateDirectory(templateId),
		TEMPLATE_PACKAGE_LAYOUT.imageDirectory
	);
}

export async function listTemplateDirectories(): Promise<string[]> {
	if (!existsSync(templateCatalogDirectory)) return [];
	const entries = await readdir(templateCatalogDirectory, {
		withFileTypes: true,
	});
	return entries
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();
}

async function listFiles(directory: string): Promise<string[]> {
	if (!existsSync(directory)) return [];
	const entries = await readdir(directory, {
		recursive: true,
		withFileTypes: true,
	});
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name));
}

export async function readTemplateBuildContext(
	manifest: TemplateManifest
): Promise<TemplateBuildContextFile[]> {
	if (manifest.image.kind !== TEMPLATE_IMAGE_KIND.BUILD) return [];
	const paths = [
		...(await listFiles(templateImageDirectory(manifest.id))),
		...(await listFiles(
			join(templatePackageRoot, TEMPLATE_PACKAGE_LAYOUT.sharedImagesDirectory)
		)),
	];
	return Promise.all(
		paths.map(async (path) => ({
			path: relative(templatePackageRoot, path)
				.split(sep)
				.join(POSIX_SEPARATOR),
			content: await readFile(path),
		}))
	);
}

export function readTemplateIcon(templateId: string): Promise<string> {
	return readFile(
		join(templateDirectory(templateId), TEMPLATE_PACKAGE_LAYOUT.iconFile),
		'utf8'
	);
}
