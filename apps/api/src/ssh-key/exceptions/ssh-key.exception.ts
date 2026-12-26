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
import { SSH_KEY_LIMITS } from '@snapflow/schemas/ssh-key/constants/ssh-key.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { SshKeyErrorCode } from '../enums/ssh-key-error-code.enum';

export const SSH_KEY_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(SshKeyErrorCode.NOT_FOUND, 'SSH key not found')
		),
	limitReached: () =>
		new BadRequestException(
			apiError(
				SshKeyErrorCode.LIMIT_REACHED,
				`An organization can have at most ${SSH_KEY_LIMITS.MAXIMUM_PER_ORGANIZATION} SSH keys. Delete a key you no longer use, then try again.`
			)
		),
	invalid: (reason: string) =>
		new BadRequestException(
			apiError(
				SshKeyErrorCode.INVALID,
				`The private key is invalid: ${reason}.`
			)
		),
	duplicate: (cause: unknown) =>
		new ConflictException(
			apiError(
				SshKeyErrorCode.DUPLICATE,
				'This organization already has this SSH key. Use the saved key instead.'
			),
			{ cause }
		),
	inUse: (cause: unknown) =>
		new ConflictException(
			apiError(
				SshKeyErrorCode.IN_USE,
				'Services still use this SSH key. Select another key for them, then try again.'
			),
			{ cause }
		),
	knownHostNotFound: () =>
		new NotFoundException(
			apiError(SshKeyErrorCode.KNOWN_HOST_NOT_FOUND, 'Known host not found')
		),
	hostKeyChanged: (host: string, expected: string, presented: string) =>
		new ConflictException(
			apiError(
				SshKeyErrorCode.HOST_KEY_CHANGED,
				`${host} presented the host key ${presented}, but ${expected} was expected. Someone may be intercepting the connection. If the server got a new key, delete the known host, then try again.`
			)
		),
} as const;
