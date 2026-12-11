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

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TEMPLATE_NO_GPU } from '@snapflow/schemas/template/constants/template.constants';
import {
	type TemplateManifest,
	templateManifestSchema,
} from '@snapflow/schemas/template/schemas/template-manifest.schema';
import * as z from 'zod';
import {
	readTemplateBuildContext,
	readTemplateIcon,
	templatePackageRoot,
} from '../src/catalog-files.js';
import { parseTemplateCatalog, templateSources } from '../src/index.js';
import {
	TEMPLATE_GENERATED_FILES,
	TEMPLATE_JSON_INDENT,
	TEMPLATE_PACKAGE_LAYOUT,
} from '../src/templates.constants.js';
import { computeTemplateVersionKey } from '../src/version-key.js';

const outputDirectory = join(
	templatePackageRoot,
	TEMPLATE_PACKAGE_LAYOUT.generatedDirectory
);

interface CatalogEntry {
	readonly id: string;
	readonly versionKey: string;
	readonly iconSvg: string;
	readonly manifest: TemplateManifest;
}

async function catalogEntry(manifest: TemplateManifest): Promise<CatalogEntry> {
	return {
		id: manifest.id,
		versionKey: await computeTemplateVersionKey(
			manifest,
			await readTemplateBuildContext(manifest)
		),
		iconSvg: await readTemplateIcon(manifest.id),
		manifest,
	};
}

function indexEntry({ id, versionKey, iconSvg, manifest }: CatalogEntry) {
	const { presentation, resources, exposures } = manifest;
	return {
		id,
		versionKey,
		appVersion: manifest.version.app,
		name: presentation.name,
		tagline: presentation.tagline,
		category: presentation.category,
		tags: presentation.tags,
		availability: presentation.availability,
		legalNotice: presentation.legalNotice,
		monochromeIcon: presentation.monochromeIcon,
		iconSvg,
		gpu:
			resources.gpu === TEMPLATE_NO_GPU ? TEMPLATE_NO_GPU : resources.gpu.mode,
		minimum: {
			cpu: resources.cpu.minimum,
			memoryGiB: resources.memoryGiB.minimum,
		},
		protocols: [
			...new Set(exposures.map((exposure) => exposure.policy.protocol)),
		],
	};
}

async function writeJson(file: string, value: unknown): Promise<void> {
	await writeFile(
		join(outputDirectory, file),
		`${JSON.stringify(value, null, TEMPLATE_JSON_INDENT)}\n`
	);
}

const entries = await Promise.all(
	parseTemplateCatalog(templateSources).map(catalogEntry)
);
await mkdir(outputDirectory, { recursive: true });
await writeJson(TEMPLATE_GENERATED_FILES.catalog, entries);
await writeJson(TEMPLATE_GENERATED_FILES.index, entries.map(indexEntry));
await writeJson(
	TEMPLATE_GENERATED_FILES.manifestJsonSchema,
	z.toJSONSchema(templateManifestSchema, { io: 'input' })
);
console.log(`Generated the catalog of ${entries.length} templates`);
