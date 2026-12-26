/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { HookParameters, StarlightPlugin } from '@astrojs/starlight/types';
import starlightTypeDoc, { typeDocSidebarGroup } from 'starlight-typedoc';
import { SDK_REFERENCE, SDK_REFERENCE_OPTIONS } from '../config/sdk-reference';

type Sidebar = NonNullable<HookParameters<'config:setup'>['config']['sidebar']>;
type SidebarItem = Sidebar[number];
type SidebarGroup = Extract<SidebarItem, { items: unknown }>;

interface ReferenceCache {
	readonly digest: string;
	readonly group: SidebarItem;
}

const PLUGIN_NAME = 'snapflow-sdk-reference';
const CONTENT_DOCS_DIRECTORY = 'content/docs';
const DIGEST_ALGORITHM = 'sha256';
const DIGEST_ENCODING = 'hex';
const TEXT_ENCODING = 'utf8';
const MISSING_FILE_CODE = 'ENOENT';

function isGroup(item: SidebarItem): item is SidebarGroup {
	return typeof item === 'object' && 'items' in item;
}

function findGroup(items: Sidebar, label: string): SidebarItem | undefined {
	for (const item of items) {
		if (!isGroup(item)) continue;
		if (item.label === label) return item;
		const nested = findGroup(item.items, label);
		if (nested) return nested;
	}
	return undefined;
}

function replaceGroup(
	items: Sidebar,
	label: string,
	group: SidebarItem
): Sidebar {
	return items.map((item) => {
		if (!isGroup(item)) return item;
		if (item.label === label) return group;
		return { ...item, items: replaceGroup(item.items, label, group) };
	});
}

async function sourceDigest(base: string): Promise<string> {
	const root = resolve(SDK_REFERENCE.workspaceRoot);
	const hash = createHash(DIGEST_ALGORITHM).update(
		JSON.stringify({ base, options: SDK_REFERENCE_OPTIONS })
	);
	const files = await Array.fromAsync(
		glob([...SDK_REFERENCE.sources], { cwd: root })
	);
	for (const file of files.sort()) {
		hash.update(file).update(await readFile(join(root, file)));
	}
	return hash.digest(DIGEST_ENCODING);
}

function isMissingFile(error: unknown): boolean {
	return (
		error instanceof Error &&
		'code' in error &&
		error.code === MISSING_FILE_CODE
	);
}

async function readCache(path: string): Promise<ReferenceCache | undefined> {
	try {
		const cache: ReferenceCache = JSON.parse(
			await readFile(path, TEXT_ENCODING)
		);
		return cache;
	} catch (error) {
		if (isMissingFile(error)) return undefined;
		throw error;
	}
}

export function sdkReference(): StarlightPlugin {
	const typeDoc = starlightTypeDoc(SDK_REFERENCE_OPTIONS);
	return {
		name: PLUGIN_NAME,
		hooks: {
			async 'config:setup'(parameters) {
				const { astroConfig, config, updateConfig } = parameters;
				const cachePath = join(
					fileURLToPath(astroConfig.srcDir),
					CONTENT_DOCS_DIRECTORY,
					SDK_REFERENCE.output,
					SDK_REFERENCE.cacheFile
				);
				const digest = await sourceDigest(astroConfig.base);
				const cache = await readCache(cachePath);
				if (cache?.digest === digest && config.sidebar) {
					updateConfig({
						sidebar: replaceGroup(
							config.sidebar,
							typeDocSidebarGroup.label,
							cache.group
						),
					});
					return;
				}
				let group: SidebarItem | undefined;
				await typeDoc.hooks['config:setup']?.({
					...parameters,
					updateConfig(update) {
						group =
							update.sidebar && findGroup(update.sidebar, SDK_REFERENCE.label);
						updateConfig(update);
					},
				});
				if (group) {
					const cache: ReferenceCache = { digest, group };
					await writeFile(cachePath, JSON.stringify(cache));
				}
			},
		},
	};
}
