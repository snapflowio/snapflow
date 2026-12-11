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
import { join } from 'node:path';
import process from 'node:process';
import { TEMPLATE_IMAGE_KIND } from '@snapflow/schemas/template/enums/template-image-kind.enum';
import {
	type TemplateManifest,
	templateManifestSchema,
} from '@snapflow/schemas/template/schemas/template-manifest.schema';
import * as z from 'zod';
import {
	listTemplateDirectories,
	readTemplateIcon,
	templateDirectory,
	templateImageDirectory,
} from '../src/catalog-files.js';
import { findTemplateIconProblems } from '../src/icon-safety.js';
import { templateSources } from '../src/index.js';
import { TEMPLATE_PACKAGE_LAYOUT } from '../src/templates.constants.js';

const FAILURE_EXIT_CODE = 1;

interface Problem {
	readonly template: string;
	readonly message: string;
}

function checkLayout(manifest: TemplateManifest): string[] {
	const problems: string[] = [];
	const directory = templateDirectory(manifest.id);
	if (!existsSync(join(directory, TEMPLATE_PACKAGE_LAYOUT.manifestFile))) {
		problems.push(
			`catalog/${manifest.id}/${TEMPLATE_PACKAGE_LAYOUT.manifestFile} is missing`
		);
	}
	const dockerfile = join(
		templateImageDirectory(manifest.id),
		TEMPLATE_PACKAGE_LAYOUT.dockerfile
	);
	const builds = manifest.image.kind === TEMPLATE_IMAGE_KIND.BUILD;
	if (builds && !existsSync(dockerfile)) {
		problems.push('a build image needs image/Dockerfile');
	}
	if (!builds && existsSync(templateImageDirectory(manifest.id))) {
		problems.push('an upstream image must not ship an image/ directory');
	}
	if (manifest.licences.length === 0) {
		problems.push('at least one licence must be declared');
	}
	return problems;
}

async function checkIcon(templateId: string): Promise<string[]> {
	if (
		!existsSync(
			join(templateDirectory(templateId), TEMPLATE_PACKAGE_LAYOUT.iconFile)
		)
	) {
		return [
			`catalog/${templateId}/${TEMPLATE_PACKAGE_LAYOUT.iconFile} is missing`,
		];
	}
	return findTemplateIconProblems(await readTemplateIcon(templateId)).map(
		(problem) => `icon: ${problem}`
	);
}

async function validateSource(
	source: unknown,
	index: number
): Promise<{ id?: string; problems: Problem[] }> {
	const parsed = templateManifestSchema.safeParse(source);
	if (!parsed.success) {
		return {
			problems: [
				{
					template: `entry ${index}`,
					message: z.prettifyError(parsed.error),
				},
			],
		};
	}
	const manifest = parsed.data;
	const messages = [
		...checkLayout(manifest),
		...(await checkIcon(manifest.id)),
	];
	return {
		id: manifest.id,
		problems: messages.map((message) => ({ template: manifest.id, message })),
	};
}

async function validateCatalog(): Promise<Problem[]> {
	const results = await Promise.all(templateSources.map(validateSource));
	const problems = results.flatMap((result) => result.problems);
	const ids = results.flatMap((result) =>
		result.id === undefined ? [] : [result.id]
	);
	const seen = new Set<string>();
	for (const id of ids) {
		if (seen.has(id)) {
			problems.push({ template: id, message: 'the id is exported twice' });
		}
		seen.add(id);
	}
	for (const directory of await listTemplateDirectories()) {
		if (!seen.has(directory)) {
			problems.push({
				template: directory,
				message:
					'catalog folder is not exported from src/index.ts or its id differs from the folder name',
			});
		}
	}
	return problems;
}

const problems = await validateCatalog();
for (const problem of problems) {
	console.error(`[${problem.template}] ${problem.message}`);
}
if (problems.length > 0) {
	process.exitCode = FAILURE_EXIT_CODE;
} else {
	console.log(`${templateSources.length} templates are valid`);
}
