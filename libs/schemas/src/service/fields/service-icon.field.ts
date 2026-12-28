/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the 'License');
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an 'AS IS' BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { type ImageType, imageDimensionsFromData } from 'image-dimensions';
import * as z from 'zod';
import {
	SERVICE_ICON_LIMITS,
	SERVICE_ICON_MESSAGES,
} from '../constants/service-icon.constants';
import { ServiceIconMediaType } from '../enums/service-icon-media-type.enum';

const BASE64_GROUP_BYTES = 3;
const BASE64_GROUP_CHARACTERS = 4;
const MAXIMUM_BASE64_LENGTH =
	Math.ceil(SERVICE_ICON_LIMITS.MAXIMUM_BYTES / BASE64_GROUP_BYTES) *
	BASE64_GROUP_CHARACTERS;

const mediaTypeSchema = z.enum(ServiceIconMediaType);
const base64Schema = z.base64().nonempty();

const DATA_URL_PATTERN = /^data:([a-z]+\/[a-z]+);base64,(.*)$/s;

const IMAGE_TYPES = {
	[ServiceIconMediaType.PNG]: 'png',
	[ServiceIconMediaType.JPEG]: 'jpeg',
	[ServiceIconMediaType.WEBP]: 'webp',
} as const satisfies Record<ServiceIconMediaType, ImageType>;

function decodeBase64(content: string): Uint8Array {
	return Uint8Array.from(atob(content), (character) => character.charCodeAt(0));
}

function serviceIconIssue(icon: string): string | null {
	const [, declaredType, content] = DATA_URL_PATTERN.exec(icon) ?? [];
	const mediaType = mediaTypeSchema.safeParse(declaredType);
	if (!mediaType.success || content === undefined) {
		return SERVICE_ICON_MESSAGES.UNSUPPORTED;
	}
	if (content.length > MAXIMUM_BASE64_LENGTH) {
		return SERVICE_ICON_MESSAGES.TOO_LARGE;
	}
	if (!base64Schema.safeParse(content).success) {
		return SERVICE_ICON_MESSAGES.UNSUPPORTED;
	}
	const size = imageDimensionsFromData(decodeBase64(content));
	if (
		size?.type !== IMAGE_TYPES[mediaType.data] ||
		size.width === 0 ||
		size.height === 0
	) {
		return SERVICE_ICON_MESSAGES.CONTENT_MISMATCH;
	}
	return Math.max(size.width, size.height) >
		SERVICE_ICON_LIMITS.MAXIMUM_DIMENSION_PIXELS
		? SERVICE_ICON_MESSAGES.DIMENSIONS
		: null;
}

export const serviceIcon = z
	.string()
	.superRefine((icon, context) => {
		const message = serviceIconIssue(icon);
		if (message) context.addIssue({ code: 'custom', message });
	})
	.meta({
		description: `Icon of the service as a base64 data URL of a PNG, JPEG or WebP image, at most ${SERVICE_ICON_LIMITS.MAXIMUM_BYTES} bytes and ${SERVICE_ICON_LIMITS.MAXIMUM_DIMENSION_PIXELS} by ${SERVICE_ICON_LIMITS.MAXIMUM_DIMENSION_PIXELS} pixels; SVG is not accepted`,
	});
