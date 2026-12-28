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

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { listBlueprintIds, readBlueprint } from './catalog';
import { logoProblems } from './logo-rules';
import { processTemplate } from './process-template';
import {
	BLUEPRINT_FILES,
	BLUEPRINTS_DIRECTORY_NAME,
	EMOJI_PATTERN,
	GARBLED_TEXT_PATTERN,
} from './template.constants';

const blueprintsDirectory = fileURLToPath(
	new URL(`../${BLUEPRINTS_DIRECTORY_NAME}`, import.meta.url)
);
const textFiles = [
	BLUEPRINT_FILES.COMPOSE,
	BLUEPRINT_FILES.TEMPLATE,
	BLUEPRINT_FILES.META,
];

const TEXT_RULES = [
	{ pattern: EMOJI_PATTERN, problem: 'contains an emoji' },
	{ pattern: GARBLED_TEXT_PATTERN, problem: 'contains garbled text' },
];

async function textProblems(id: string): Promise<string[]> {
	const contents = await Promise.all(
		textFiles.map((file) =>
			readFile(join(blueprintsDirectory, id, file), 'utf8')
		)
	);
	return textFiles.flatMap((file, index) =>
		TEXT_RULES.filter(({ pattern }) => pattern.test(contents[index] ?? '')).map(
			({ problem }) => `${id}/${file}: ${problem}`
		)
	);
}

async function validate(id: string): Promise<string[]> {
	try {
		const blueprint = await readBlueprint(blueprintsDirectory, id);
		await processTemplate(blueprint, {
			generateDomain: () => `${id}.templates.invalid`,
		});
		const { logo, logoDark } = blueprint.meta;
		const results = await Promise.all([
			textProblems(id),
			logoProblems(id, logo, blueprint.logoPath),
			logoDark && blueprint.logoDarkPath
				? logoProblems(id, logoDark, blueprint.logoDarkPath)
				: [],
		]);
		return results.flat();
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		return [reason.startsWith(`${id}`) ? reason : `${id}: ${reason}`];
	}
}

const ids = await listBlueprintIds(blueprintsDirectory);
const problems = (await Promise.all(ids.map(validate))).flat();
for (const problem of problems) process.stderr.write(`${problem}\n`);
process.stdout.write(
	`${ids.length} templates checked, ${problems.length} problems\n`
);
if (problems.length > 0) process.exitCode = 1;
