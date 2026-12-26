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

import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { ZodError, z } from 'zod';
import { BLUEPRINT_FILES, BLUEPRINT_ID_PATTERN } from './template.constants';
import {
	type BlueprintMeta,
	blueprintMetaSchema,
	type TemplateToml,
	templateTomlSchema,
} from './template.schemas';
import { TemplateError } from './template-error';

export interface Blueprint {
	meta: BlueprintMeta;
	compose: string;
	toml: string;
	template: TemplateToml;
	instructions: string | null;
	logoPath: string;
	logoDarkPath: string | null;
}

async function readOptional(path: string): Promise<string | null> {
	try {
		return await readFile(path, 'utf8');
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
			return null;
		}
		throw error;
	}
}

function describeError(error: unknown): string {
	if (error instanceof ZodError) return z.prettifyError(error);
	return error instanceof Error ? error.message : String(error);
}

function parseWith<T>(id: string, file: string, parse: () => T): T {
	try {
		return parse();
	} catch (error) {
		throw new TemplateError(`${id}/${file}: ${describeError(error)}`, {
			cause: error,
		});
	}
}

async function requireLogo(
	directory: string,
	id: string,
	file: string
): Promise<string> {
	const path = join(directory, file);
	try {
		await access(path);
	} catch (error) {
		throw new TemplateError(`${id}: logo "${file}" is missing`, {
			cause: error,
		});
	}
	return path;
}

export async function readBlueprint(
	blueprintsDirectory: string,
	id: string
): Promise<Blueprint> {
	if (!BLUEPRINT_ID_PATTERN.test(id)) {
		throw new TemplateError(`Invalid template id "${id}"`);
	}
	const directory = join(blueprintsDirectory, id);
	const [metaText, compose, toml, instructions] = await Promise.all([
		readFile(join(directory, BLUEPRINT_FILES.META), 'utf8'),
		readFile(join(directory, BLUEPRINT_FILES.COMPOSE), 'utf8'),
		readFile(join(directory, BLUEPRINT_FILES.TEMPLATE), 'utf8'),
		readOptional(join(directory, BLUEPRINT_FILES.INSTRUCTIONS)),
	]);
	const meta = parseWith(id, BLUEPRINT_FILES.META, () =>
		blueprintMetaSchema.parse(JSON.parse(metaText))
	);
	if (meta.id !== id) {
		throw new TemplateError(
			`${id}/${BLUEPRINT_FILES.META}: id "${meta.id}" does not match its folder`
		);
	}
	const template = parseWith(id, BLUEPRINT_FILES.TEMPLATE, () =>
		templateTomlSchema.parse(parseToml(toml))
	);
	const logoPath = await requireLogo(directory, id, meta.logo);
	const logoDarkPath = meta.logoDark
		? await requireLogo(directory, id, meta.logoDark)
		: null;
	return {
		meta,
		compose,
		toml,
		template,
		instructions,
		logoPath,
		logoDarkPath,
	};
}

export async function listBlueprintIds(
	blueprintsDirectory: string
): Promise<string[]> {
	const entries = await readdir(blueprintsDirectory, { withFileTypes: true });
	return entries
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();
}

export async function loadCatalog(
	blueprintsDirectory: string
): Promise<Blueprint[]> {
	const ids = await listBlueprintIds(blueprintsDirectory);
	return Promise.all(ids.map((id) => readBlueprint(blueprintsDirectory, id)));
}
