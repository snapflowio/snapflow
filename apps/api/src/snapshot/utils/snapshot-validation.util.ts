/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import {
	ImageReference,
	ImageReferenceError,
} from '@snapflow/schemas/registry/values/image-reference.value';
import { apiError } from '../../common/utils/error/api-error.util';
import { isPublicHost } from '../../common/utils/ip-address.util';
import { SnapshotErrorCode } from '../enums/snapshot-error-code.enum';

export function assertPublicImageRegistry(name: string): void {
	if (isPublicHost(parseImageReference(name).domain)) return;
	throw new BadRequestException(
		apiError(
			SnapshotErrorCode.IMAGE_NAME_INVALID,
			'The image registry must be a public host, not localhost, a private network or a link-local address.'
		)
	);
}

function parseImageReference(name: string): ImageReference {
	try {
		return ImageReference.parse(name);
	} catch (error) {
		if (error instanceof ImageReferenceError) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.IMAGE_NAME_INVALID,
					`The image name is invalid: ${error.message} Correct it and try again.`
				),
				{ cause: error }
			);
		}
		throw error;
	}
}

export function normalizeEntrypoint(
	entrypoint?: string[]
): string[] | undefined {
	const parts = entrypoint?.filter((part) => part.trim().length > 0) ?? [];
	return parts.length > 0 ? parts : undefined;
}
