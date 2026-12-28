/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	NotFoundException,
} from '@nestjs/common';
import { DESTINATION_LIMITS } from '@snapflow/schemas/destination/constants/destination.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { DestinationErrorCode } from '../enums/destination-error-code.enum';

export const DESTINATION_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(DestinationErrorCode.NOT_FOUND, 'Destination not found')
		),
	limitReached: () =>
		new BadRequestException(
			apiError(
				DestinationErrorCode.LIMIT_REACHED,
				`An organization can have at most ${DESTINATION_LIMITS.MAXIMUM_PER_ORGANIZATION} destinations. Delete a destination you no longer use, then try again.`
			)
		),
	connectionFailed: (bucket: string, reason: string, cause: unknown) =>
		new BadRequestException(
			apiError(
				DestinationErrorCode.CONNECTION_FAILED,
				`Could not use the bucket ${bucket}: ${reason}. Check the endpoint, region, bucket and keys, then try again.`
			),
			{ cause }
		),
	inUse: (cause: unknown) =>
		new ConflictException(
			apiError(
				DestinationErrorCode.IN_USE,
				'Backups still use this destination. Delete them or move them to another destination, then try again.'
			),
			{ cause }
		),
	changed: () =>
		new ConflictException(
			apiError(
				DestinationErrorCode.CHANGED,
				'The connection of this destination was changed at the same time. Reload it, check the values, then try again.'
			)
		),
	fileDeletionPending: (cause: unknown) =>
		new ConflictException(
			apiError(
				DestinationErrorCode.FILE_DELETION_PENDING,
				'Files of deleted backups are still being removed from this destination. Wait until that is done, or delete the destination without removing them.'
			),
			{ cause }
		),
	encryptionKeyInvalid: (cause: unknown) =>
		new BadRequestException(
			apiError(
				DestinationErrorCode.ENCRYPTION_KEY_INVALID,
				'The encryption key is not a valid age identity. Copy the whole key, or leave it out to let Snapflow create one.'
			),
			{ cause }
		),
	encryptionKeyFixed: () =>
		new ConflictException(
			apiError(
				DestinationErrorCode.ENCRYPTION_KEY_FIXED,
				'The encryption key cannot be changed, because existing backups need it. Create another destination to use a different key.'
			)
		),
	encryptionKeyMissing: () =>
		new NotFoundException(
			apiError(
				DestinationErrorCode.ENCRYPTION_KEY_MISSING,
				'This destination has no encryption key. Turn on encryption to create one.'
			)
		),
	fileNotFound: () =>
		new NotFoundException(
			apiError(
				DestinationErrorCode.FILE_NOT_FOUND,
				'The file no longer exists in the destination. Reload the list and pick another file.'
			)
		),
	fileUnreadable: (cause: unknown) =>
		new BadRequestException(
			apiError(
				DestinationErrorCode.FILE_UNREADABLE,
				'The encryption key of this destination cannot decrypt the file. Use the destination the file was written with, or add a destination with its key.'
			),
			{ cause }
		),
} as const;
