/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadContainer } from '../../../machine/dto/contract/workload-pod.dto';
import { ContainerMountKind } from '../../../workload/enums/container-mount-kind.enum';
import { GuestCapability } from '../../../workload/enums/guest-capability.enum';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import {
	type ServiceRelease,
	serviceReleaseSchema,
} from '../../schemas/service-release.schema';

export const FILES_IMAGE_NAME = 'pod/files';

type PodImage = Pick<WorkloadContainer, 'name' | 'image'>;

function namedImages({ spec }: WorkloadPodSource): PodImage[] {
	return [
		...spec.containers,
		...(spec.filesImage
			? [{ name: FILES_IMAGE_NAME, image: spec.filesImage }]
			: []),
	];
}

export function releaseImages({ pod }: ServiceRelease): Record<string, string> {
	return Object.fromEntries(
		namedImages(pod).map(({ name, image }) => [name, image])
	);
}

export function withPodImages(
	pod: WorkloadPodSource,
	imageOf: (image: PodImage) => string
): WorkloadPodSource {
	return {
		...pod,
		spec: {
			...pod.spec,
			containers: pod.spec.containers.map((container) => ({
				...container,
				image: imageOf(container),
			})),
			filesImage:
				pod.spec.filesImage &&
				imageOf({ name: FILES_IMAGE_NAME, image: pod.spec.filesImage }),
		},
	};
}

export function podImages(pod: WorkloadPodSource): string[] {
	return [...new Set(namedImages(pod).map(({ image }) => image))];
}

function mountsKind(
	{ spec }: WorkloadPodSource,
	mountKind: ContainerMountKind
): boolean {
	return spec.containers.some(({ mounts }) =>
		mounts?.some(({ kind }) => kind === mountKind)
	);
}

export function mountsDataVolume(pod: WorkloadPodSource): boolean {
	return mountsKind(pod, ContainerMountKind.DATA_VOLUME);
}

export function podCapabilities(pod: WorkloadPodSource): GuestCapability[] {
	return mountsKind(pod, ContainerMountKind.DOCKER_SOCKET)
		? [GuestCapability.DOCKER]
		: [];
}

export function serializeRelease(release: ServiceRelease): string {
	return JSON.stringify(release);
}

export function parseRelease(serialized: string): ServiceRelease | null {
	const release = serviceReleaseSchema.safeParse(JSON.parse(serialized));
	return release.success ? release.data : null;
}
