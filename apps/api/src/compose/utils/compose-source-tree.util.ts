/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isUtf8 } from 'node:buffer';
import { posix } from 'node:path';
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import type { ComposeMountedFile } from '../../machine/dto/contract/prepare-compose.dto';
import type { ContainerMount } from '../../machine/dto/contract/workload-pod.dto';
import type { OpenedServiceMount } from '../../service/types/service-mount.types';
import { relativeMountFilePath } from '../../service/utils/mount-path.util';
import { COMPOSE_STORAGE } from '../constants/compose.constants';
import type { ComposeProject } from '../types/compose-project.types';

const SOURCE_ROOT_PATH = '.';

export interface SourceFile {
	content: Pick<ContainerMount, 'content' | 'imageFiles'>;
	text: string | null;
}

export interface SourceTree {
	root: string;
	volumeDirectory: string;
	file(path: string): SourceFile | undefined;
	directory(path: string): Pick<ContainerMount, 'files' | 'imageFiles'>;
}

export function textFile(text: string): SourceFile {
	return { content: { content: text }, text };
}

export function repositoryTree({
	sourceRoot,
	sources,
}: Pick<ComposeProject, 'sourceRoot' | 'sources'>): SourceTree {
	const find = (path: string, directory: boolean) => {
		const source = sources.find(
			(candidate) =>
				candidate.path === (path || SOURCE_ROOT_PATH) &&
				candidate.directory === directory
		);
		return (
			source && {
				content: source.content,
				mount: { imageFiles: { path: source.path, digest: source.digest } },
			}
		);
	};
	return {
		root: sourceRoot,
		volumeDirectory: COMPOSE_STORAGE.BINDS,
		file: (path) => {
			const source = find(path, false);
			return source && { content: source.mount, text: decoded(source.content) };
		},
		directory: (path) => find(path, true)?.mount ?? {},
	};
}

export function mountedFiles(
	mounts: readonly OpenedServiceMount[]
): ComposeMountedFile[] {
	return mounts.flatMap(({ type, filePath, content }) =>
		type === ServiceMountType.FILE && filePath
			? [
					{
						path: posix.normalize(relativeMountFilePath(filePath)),
						content: content ?? '',
					},
				]
			: []
	);
}

export function projectFileTree(
	mounts: readonly OpenedServiceMount[]
): SourceTree {
	const files = new Map(
		mountedFiles(mounts).map(({ path, content }) => [path, content] as const)
	);
	return {
		root: COMPOSE_STORAGE.FILES_ROOT,
		volumeDirectory: COMPOSE_STORAGE.FILES,
		file: (path) => {
			const text = files.get(path);
			return text === undefined ? undefined : textFile(text);
		},
		directory: (path) => {
			const directory = path ? `${path}${posix.sep}` : '';
			return {
				files: [...files]
					.filter(([file]) => file.startsWith(directory))
					.map(([file, content]) => ({
						path: file.slice(directory.length),
						content,
					})),
			};
		},
	};
}

function decoded(content: string | undefined): string | null {
	if (content === undefined) return null;
	const bytes = Buffer.from(content, 'base64');
	return isUtf8(bytes) ? bytes.toString() : null;
}
