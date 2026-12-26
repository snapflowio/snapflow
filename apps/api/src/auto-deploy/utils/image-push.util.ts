/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LATEST_IMAGE_TAG } from '@snapflow/schemas/registry/constants/image-reference.constants';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import {
	dockerHubPushSchema,
	githubPackagePushSchema,
	imageReferenceSchema,
	registryNotificationSchema,
} from '../schemas/image-push.schema';
import type { ImagePush } from '../types/deploy-event.types';

const REGISTRY_PUSH_ACTION = 'push';
const TRAILING_TAG_SEPARATOR = /:$/;

export function imagePushes(payload: unknown): ImagePush[] | null {
	const published = githubPackagePushSchema.safeParse(payload).data;
	if (published) {
		const { version, sender } = published;
		return imagePush(
			version.package_url.toLowerCase().replace(TRAILING_TAG_SEPARATOR, ''),
			version.container_metadata?.tag?.name,
			sender?.login
		);
	}
	const hub = dockerHubPushSchema.safeParse(payload).data;
	if (hub) {
		const { tag, pusher } = hub.push_data;
		return imagePush(hub.repository.repo_name, tag, pusher);
	}
	const notification = registryNotificationSchema.safeParse(payload).data;
	if (notification) {
		return notification.events.flatMap(({ action, target, request, actor }) => {
			const { repository, tag } = target;
			if (action !== REGISTRY_PUSH_ACTION || !repository || !tag) return [];
			const name = request?.host ? `${request.host}/${repository}` : repository;
			return imagePush(name, tag, actor?.name);
		});
	}
	const reference = imageReferenceSchema.safeParse(payload).data;
	return reference
		? imagePush(reference.image).map((image) => ({
				...image,
				tag: image.tag ?? LATEST_IMAGE_TAG,
			}))
		: null;
}

function imagePush(
	value: string,
	tag?: string | null,
	pusher?: string | null
): ImagePush[] {
	const reference = ImageReference.tryParse(value);
	if (!reference) return [];
	return [
		{
			name: reference.name,
			tag: tag || reference.tag || null,
			pusher: pusher || null,
		},
	];
}
