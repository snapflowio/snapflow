/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import { sha256Hex } from '../../common/utils/sha256.util';
import type { ContainerMount } from '../../machine/dto/contract/workload-pod.dto';
import type { OpenedServiceMount } from '../../service/types/service-mount.types';
import {
	isAbsoluteMountPath,
	mountPathCovers,
} from '../../service/utils/mount-path.util';
import { ContainerMountKind } from '../../workload/enums/container-mount-kind.enum';
import {
	COMPOSE_STORAGE,
	HOST_SYSTEM_PATHS,
} from '../constants/compose.constants';
import {
	COMPOSE_PROBLEMS,
	COMPOSE_WARNINGS,
} from '../constants/compose-message.constants';
import type {
	ComposeBuild,
	ComposeConfig,
	ComposeFileReference,
	ComposeFileSource,
	ComposeServiceConfig,
	ComposeServiceVolume,
} from '../schemas/compose-config.schema';
import type { ComposeProject } from '../types/compose-project.types';
import type { ComposeReport } from './compose-report.util';
import {
	projectFileTree,
	repositoryTree,
	type SourceFile,
	type SourceTree,
	textFile,
} from './compose-source-tree.util';

const EXECUTABLE_BITS = 0o111;
const OCTAL = 8;
const TMPFS_OPTION_SEPARATOR = ':';
const PARENT_DIRECTORY = '..';

const VOLUME_TYPE = {
	BIND: 'bind',
	VOLUME: 'volume',
	TMPFS: 'tmpfs',
} as const;

const REFERENCE_KIND = { CONFIG: 'config', SECRET: 'secret' } as const;

const DOCKER_SOCKETS: ReadonlySet<string> = new Set(
	COMPOSE_STORAGE.DOCKER_SOCKETS
);
const TIME_ZONE_FILES: ReadonlySet<string> = new Set(
	COMPOSE_STORAGE.TIME_ZONE_FILES
);

interface SourceLocation {
	tree: SourceTree;
	path: string;
	volumePath: string;
}

export function anonymousVolumePath(container: string, target: string): string {
	const digest = sha256Hex(target).slice(0, COMPOSE_STORAGE.PATH_DIGEST_LENGTH);
	return posix.join(COMPOSE_STORAGE.ANONYMOUS, container, digest);
}

export class ComposeStorage {
	private readonly config: ComposeConfig;
	private readonly trees: readonly SourceTree[];
	private readonly writtenPaths: readonly string[];

	constructor(
		project: ComposeProject,
		private readonly mounts: readonly OpenedServiceMount[],
		private readonly variables: Readonly<Record<string, string>>,
		private readonly report: ComposeReport
	) {
		this.config = project.config;
		this.trees = [repositoryTree(project), projectFileTree(mounts)];
		this.writtenPaths = Object.values(this.config.services).flatMap(
			({ volumes }) =>
				(volumes ?? []).flatMap(({ type, source, read_only }) => {
					const location =
						type === VOLUME_TYPE.BIND && !read_only && this.locate(source);
					return location && !location.tree.file(location.path)
						? [location.volumePath]
						: [];
				})
		);
		this.checkVolumes();
		this.checkServiceMounts();
	}

	mountsOf(name: string, service: ComposeServiceConfig): ContainerMount[] {
		const mounts = [
			...(service.volumes ?? []).flatMap((volume) =>
				this.volumeMount(name, volume)
			),
			...(service.tmpfs ?? []).map((entry) => this.temporaryMount(name, entry)),
			...(service.configs ?? []).flatMap((reference) =>
				this.referenceMount(name, reference, REFERENCE_KIND.CONFIG)
			),
			...(service.secrets ?? []).flatMap((reference) =>
				this.referenceMount(name, reference, REFERENCE_KIND.SECRET)
			),
			...this.mounts
				.filter(({ serviceName }) => serviceName === name)
				.map(serviceMount),
		].map((mount) => ({ ...mount, target: normalizedTarget(mount.target) }));
		for (const { target } of mounts) {
			if (!isAbsoluteMountPath(target)) {
				this.report.problem(COMPOSE_PROBLEMS.mountTarget(name, target));
			}
		}
		return [...new Map(mounts.map((mount) => [mount.target, mount])).values()];
	}

	buildSecrets(
		name: string,
		{ secrets }: ComposeBuild
	): Record<string, string> {
		return Object.fromEntries(
			(secrets ?? []).flatMap(({ source, target }) => {
				const file = this.referenceContent(
					name,
					source,
					REFERENCE_KIND.SECRET,
					this.config.secrets?.[source]
				);
				if (!file) return [];
				if (file.text === null) {
					this.report.problem(
						COMPOSE_PROBLEMS.buildSecretNotText(name, source)
					);
					return [];
				}
				return [[target ?? source, file.text]];
			})
		);
	}

	private volumeMount(
		name: string,
		volume: ComposeServiceVolume
	): ContainerMount[] {
		const { type, source, target, read_only: readOnly } = volume;
		switch (type) {
			case VOLUME_TYPE.VOLUME:
				return [
					{
						kind: ContainerMountKind.DATA_VOLUME,
						source: source
							? posix.join(
									COMPOSE_STORAGE.NAMED,
									source,
									volume.volume?.subpath ?? ''
								)
							: anonymousVolumePath(name, normalizedTarget(target)),
						target,
						readOnly,
					},
				];
			case VOLUME_TYPE.TMPFS:
				if (volume.tmpfs?.size) {
					this.report.warn(COMPOSE_WARNINGS.tmpfsSize(name, target));
				}
				return [{ kind: ContainerMountKind.TMPFS, target, readOnly }];
			case VOLUME_TYPE.BIND:
				return this.bindMount(name, volume);
			default:
				this.report.problem(COMPOSE_PROBLEMS.mountKind(name, type));
				return [];
		}
	}

	private bindMount(
		name: string,
		{ source = '', target, read_only: readOnly }: ComposeServiceVolume
	): ContainerMount[] {
		if (DOCKER_SOCKETS.has(source)) {
			return [{ kind: ContainerMountKind.DOCKER_SOCKET, target, readOnly }];
		}
		const location = this.locate(source);
		if (!location) return this.hostBindMount(name, source, target, readOnly);
		const file = location.tree.file(location.path);
		if (file) {
			if (!readOnly)
				this.report.warn(COMPOSE_WARNINGS.writableFile(name, target));
			return [fileMount(target, file, { readOnly })];
		}
		const files = location.tree.directory(location.path);
		const missing = !files.imageFiles && !files.files?.length;
		if (missing && posix.extname(location.path) && posix.extname(target)) {
			this.report.problem(
				COMPOSE_PROBLEMS.sourceFileMissing(name, location.path)
			);
			return [];
		}
		return this.isWritten(location)
			? [
					{
						kind: ContainerMountKind.DATA_VOLUME,
						source: location.volumePath,
						target,
						readOnly,
						...files,
					},
				]
			: [{ kind: ContainerMountKind.DIRECTORY, target, readOnly, ...files }];
	}

	private temporaryMount(name: string, entry: string): ContainerMount {
		const [target, options] = entry.split(TMPFS_OPTION_SEPARATOR);
		if (options) this.report.warn(COMPOSE_WARNINGS.tmpfsSize(name, target));
		return { kind: ContainerMountKind.TMPFS, target };
	}

	private referenceMount(
		name: string,
		{ source, target, mode }: ComposeFileReference,
		kind: (typeof REFERENCE_KIND)[keyof typeof REFERENCE_KIND]
	): ContainerMount[] {
		const secret = kind === REFERENCE_KIND.SECRET;
		const definition = (secret ? this.config.secrets : this.config.configs)?.[
			source
		];
		const file = this.referenceContent(name, source, kind, definition);
		if (!file) return [];
		const directory = secret
			? COMPOSE_STORAGE.SECRET_DIRECTORY
			: COMPOSE_STORAGE.CONFIG_DIRECTORY;
		return [
			fileMount(posix.resolve(directory, target ?? source), file, {
				readOnly: true,
				executable: isExecutable(mode) || undefined,
			}),
		];
	}

	private referenceContent(
		service: string,
		name: string,
		kind: string,
		definition: ComposeFileSource | undefined
	): SourceFile | null {
		if (definition?.external) {
			this.report.problem(COMPOSE_PROBLEMS.externalReference(kind, name));
			return null;
		}
		const content =
			definition?.content ??
			(definition?.environment && this.variables[definition.environment]);
		if (content !== undefined) return textFile(content);
		if (definition?.file === undefined) {
			this.report.problem(
				COMPOSE_PROBLEMS.referenceUnknown(service, kind, name)
			);
			return null;
		}
		const location = this.locate(definition.file);
		const file = location?.tree.file(location.path);
		if (!file) this.report.problem(COMPOSE_PROBLEMS.fileMissing(kind, name));
		return file ?? null;
	}

	private locate(source: string | undefined): SourceLocation | null {
		if (!source) return null;
		for (const tree of this.trees) {
			const path = posix.relative(tree.root, source);
			if (
				path !== PARENT_DIRECTORY &&
				!path.startsWith(`${PARENT_DIRECTORY}/`)
			) {
				return {
					tree,
					path,
					volumePath: posix.join(tree.volumeDirectory, path),
				};
			}
		}
		return null;
	}

	private isWritten({ volumePath }: SourceLocation): boolean {
		return this.writtenPaths.some(
			(written) =>
				mountPathCovers(written, volumePath) ||
				mountPathCovers(volumePath, written)
		);
	}

	private hostBindMount(
		name: string,
		source: string,
		target: string,
		readOnly: boolean | undefined
	): ContainerMount[] {
		if (TIME_ZONE_FILES.has(source)) {
			this.report.warn(COMPOSE_WARNINGS.timeZone(name, source));
			return [];
		}
		const path = normalizedTarget(source);
		if (!posix.isAbsolute(path) || isHostSystemPath(path)) {
			this.report.problem(COMPOSE_PROBLEMS.hostBind(name, source));
			return [];
		}
		if (posix.extname(path) || posix.extname(target)) {
			this.report.problem(COMPOSE_PROBLEMS.hostFile(name, source));
			return [];
		}
		this.report.warn(COMPOSE_WARNINGS.hostFolder(name, source));
		return [
			{
				kind: ContainerMountKind.DATA_VOLUME,
				source: posix.join(COMPOSE_STORAGE.HOST_FOLDERS, path),
				target,
				readOnly,
			},
		];
	}

	private checkVolumes(): void {
		for (const [name, volume] of Object.entries(this.config.volumes ?? {})) {
			if (volume?.external) {
				this.report.warn(COMPOSE_WARNINGS.externalVolume(name));
			}
			if (Object.values(volume?.driver_opts ?? {}).some(isSetOption)) {
				this.report.problem(COMPOSE_PROBLEMS.volumeDriver(name));
			}
		}
	}

	private checkServiceMounts(): void {
		for (const { type, serviceName, mountPath } of this.mounts) {
			if (serviceName && !Object.hasOwn(this.config.services, serviceName)) {
				this.report.warn(
					COMPOSE_WARNINGS.mountUnknownService(mountPath, serviceName)
				);
			}
			if (!serviceName && type === ServiceMountType.VOLUME) {
				this.report.warn(COMPOSE_WARNINGS.mountWithoutService(mountPath));
			}
		}
	}
}

function isHostSystemPath(path: string): boolean {
	return HOST_SYSTEM_PATHS.some(
		(system) => mountPathCovers(system, path) || mountPathCovers(path, system)
	);
}

function isSetOption(value: unknown): boolean {
	return value !== null && value !== undefined && value !== '';
}

function fileMount(
	target: string,
	{ content }: SourceFile,
	options: Pick<ContainerMount, 'readOnly' | 'executable'> = {}
): ContainerMount {
	return { kind: ContainerMountKind.FILE, target, ...content, ...options };
}

function serviceMount({
	type,
	volumeName,
	mountPath,
	content,
}: OpenedServiceMount): ContainerMount {
	return type === ServiceMountType.VOLUME
		? {
				kind: ContainerMountKind.DATA_VOLUME,
				source: posix.join(COMPOSE_STORAGE.NAMED, volumeName ?? ''),
				target: mountPath,
			}
		: fileMount(mountPath, textFile(content ?? ''));
}

export function normalizedTarget(target: string): string {
	const normalized = posix.normalize(target);
	return normalized.length > 1 && normalized.endsWith(posix.sep)
		? normalized.slice(0, -1)
		: normalized;
}

function isExecutable(mode: string | number | undefined): boolean {
	const bits = typeof mode === 'string' ? Number.parseInt(mode, OCTAL) : mode;
	return bits !== undefined && (bits & EXECUTABLE_BITS) !== 0;
}
