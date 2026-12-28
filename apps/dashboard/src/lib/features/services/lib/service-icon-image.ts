/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { SERVICE_ICON_LIMITS } from '@snapflow/schemas/service/constants/service-icon.constants';
import { ServiceIconMediaType } from '@snapflow/schemas/service/enums/service-icon-media-type.enum';
import { serviceIcon } from '@snapflow/schemas/service/fields/service-icon.field';

const VECTOR_IMAGE_TYPE = 'image/svg+xml';
const ICON_SIZE = { LARGE: 256, MEDIUM: 128, SMALL: 64 } as const;

const SOURCE_TYPES: ReadonlySet<string> = new Set([
	...Object.values(ServiceIconMediaType),
	VECTOR_IMAGE_TYPE,
]);

export const SERVICE_ICON_ACCEPT = [...SOURCE_TYPES].join(',');
export const SERVICE_ICON_HINT =
	'PNG, JPEG, WebP or SVG. Square images look best.';

const UNSUPPORTED_MESSAGE = 'Choose a PNG, JPEG, WebP or SVG image.';
const UNREADABLE_MESSAGE = 'This image could not be read. Try another file.';
const TOO_LARGE_MESSAGE = `This image stays above ${formatBytes(SERVICE_ICON_LIMITS.MAXIMUM_BYTES)} after resizing. Try a simpler one.`;

export type ServiceIconResult = { icon: string } | { error: string };

async function loadImage(file: File): Promise<HTMLImageElement> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();
		return image;
	} finally {
		URL.revokeObjectURL(url);
	}
}

function renderIcon(image: HTMLImageElement, size: number): string | null {
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const context = canvas.getContext('2d');
	if (!context) return null;
	const width = image.naturalWidth || size;
	const height = image.naturalHeight || size;
	const scale = size / Math.max(width, height);
	context.drawImage(
		image,
		(size - width * scale) / 2,
		(size - height * scale) / 2,
		width * scale,
		height * scale
	);
	return canvas.toDataURL(ServiceIconMediaType.WEBP);
}

export async function serviceIconFromFile(
	file: File
): Promise<ServiceIconResult> {
	if (!SOURCE_TYPES.has(file.type)) return { error: UNSUPPORTED_MESSAGE };
	let image: HTMLImageElement;
	try {
		image = await loadImage(file);
	} catch {
		return { error: UNREADABLE_MESSAGE };
	}
	const icon = Object.values(ICON_SIZE)
		.map((size) => renderIcon(image, size))
		.find((candidate) => serviceIcon.safeParse(candidate).success);
	return icon ? { icon } : { error: TOO_LARGE_MESSAGE };
}
