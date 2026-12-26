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
	ForbiddenException,
	NotFoundException,
} from '@nestjs/common';
import { GIT_PROVIDER_LIMITS } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { GitProviderErrorCode } from '../enums/git-provider-error-code.enum';

export const GIT_PROVIDER_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(GitProviderErrorCode.NOT_FOUND, 'Git provider not found')
		),
	limitReached: () =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.LIMIT_REACHED,
				`An organization can have at most ${GIT_PROVIDER_LIMITS.MAXIMUM_PER_ORGANIZATION} git providers. Delete a provider you no longer use, then try again.`
			)
		),
	inUse: (cause: unknown) =>
		new ConflictException(
			apiError(
				GitProviderErrorCode.IN_USE,
				'Services still deploy from this git provider. Select another source for them, then try again.'
			),
			{ cause }
		),
	forbidden: () =>
		new ForbiddenException(
			apiError(
				GitProviderErrorCode.FORBIDDEN,
				'Only the person who added this git provider, or an owner or admin of the organization, can change it.'
			)
		),
	unsupportedChange: () =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.UNSUPPORTED_CHANGE,
				'A GitHub App gets its credentials and repositories from GitHub. Change them there, or add another provider.'
			)
		),
	workspaceRequired: () =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.WORKSPACE_REQUIRED,
				'Enter exactly one Bitbucket workspace.'
			)
		),
	notConnected: () =>
		new ConflictException(
			apiError(
				GitProviderErrorCode.NOT_CONNECTED,
				'This git provider is not connected. Connect it in the settings, then try again.'
			)
		),
	busy: () =>
		new ConflictException(
			apiError(
				GitProviderErrorCode.BUSY,
				'The access to this git provider is being renewed. Try again in a few seconds.'
			)
		),
	stateInvalid: () =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.STATE_INVALID,
				'This link expired, was already used or was opened in another session. Start again from the git provider settings.'
			)
		),
	organizationChanged: () =>
		new ConflictException(
			apiError(
				GitProviderErrorCode.ORGANIZATION_CHANGED,
				'You switched to another organization while connecting. Switch back, then start again.'
			)
		),
	authorizationDenied: () =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.AUTHORIZATION_DENIED,
				'The access was not granted. Connect the provider again and approve the request.'
			)
		),
	authorizationFailed: (host: string, reason: string) =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.AUTHORIZATION_FAILED,
				`${host} did not complete the authorization: ${reason}. Check the client ID, the client secret and the redirect URL, then try again.`
			)
		),
	installationInvalid: () =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.INSTALLATION_INVALID,
				'GitHub does not know this installation of the app. Install the app again from the git provider settings.'
			)
		),
	accessRefused: (host: string) =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.ACCESS_REFUSED,
				`${host} refused the request. Check that the account or key may read the repository, and connect the provider again if its access was revoked.`
			)
		),
	requestFailed: (host: string, reason: string) =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.REQUEST_FAILED,
				`Could not use ${host}: ${reason}.`
			)
		),
	repositoryNotFound: () =>
		new NotFoundException(
			apiError(
				GitProviderErrorCode.REPOSITORY_NOT_FOUND,
				'The repository does not exist, or the account or key cannot read it.'
			)
		),
	branchNotFound: (branch: string) =>
		new NotFoundException(
			apiError(
				GitProviderErrorCode.BRANCH_NOT_FOUND,
				`The repository has no branch named ${branch}.`
			)
		),
	sshKeyRequired: () =>
		new BadRequestException(
			apiError(
				GitProviderErrorCode.SSH_KEY_REQUIRED,
				'Select an SSH key to use an SSH repository address.'
			)
		),
} as const;
