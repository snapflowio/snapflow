/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BASE_ERROR_CODES } from '@better-auth/core/error';
import { SANCTIONED_REGION_MESSAGE } from '../../location/constants/sanctioned-region.constants';

export const AUTH_ERROR = {
	API_KEY_METADATA_SERVER_ONLY: {
		code: 'API_KEY_METADATA_SERVER_ONLY',
		message:
			'API key metadata is set by Snapflow and cannot be changed. Update only the name or enabled state.',
	},
	MACHINE_ENROLLMENT_KEY_UPDATE_UNSUPPORTED: {
		code: 'MACHINE_ENROLLMENT_KEY_UPDATE_UNSUPPORTED',
		message:
			'Enrollment keys cannot be changed. Revoke the key and create a new one instead.',
	},
	API_KEY_DELETE_BUSY: {
		code: 'API_KEY_DELETE_BUSY',
		message:
			'The API key is in use by a request that is still running. Wait a moment and delete it again.',
	},
	FRESH_SESSION_REQUIRED: {
		code: BASE_ERROR_CODES.SESSION_NOT_FRESH.code,
		message: 'Recent authentication is required. Sign in again and retry.',
	},
	IMPERSONATION_FORBIDDEN: {
		code: 'IMPERSONATION_FORBIDDEN',
		message:
			'This action needs the account owner and is not available while impersonating. Stop impersonating and ask the user to do it.',
	},
	AUTH_METHOD_NOT_ALLOWED: {
		code: 'AUTH_METHOD_NOT_ALLOWED',
		message:
			'This endpoint does not accept this kind of credential. Make account and billing changes in the Snapflow dashboard, and call API-key endpoints with an API key.',
	},
	DISPOSABLE_EMAIL: {
		code: 'DISPOSABLE_EMAIL',
		message:
			'Disposable email addresses cannot create a Snapflow account. Sign up with a permanent email address.',
	},
	SANCTIONED_REGION: {
		code: 'SANCTIONED_REGION',
		message: SANCTIONED_REGION_MESSAGE,
	},
	SIGNUP_CLOSED: {
		code: 'SIGNUP_CLOSED',
		message:
			'Snapflow is not taking new sign-ups right now. If a team invited you, sign up with the email address the invitation was sent to.',
	},
	ACCOUNT_PENDING_APPROVAL: {
		code: 'ACCOUNT_PENDING_APPROVAL',
		message:
			"You're on the Snapflow waitlist. We'll email you as soon as your account is ready.",
	},
	ACCOUNT_NOT_APPROVED: {
		code: 'ACCOUNT_NOT_APPROVED',
		message:
			'Your Snapflow account was not approved. Contact support@snapflow.io if you think this is a mistake.',
	},
	USER_NAME_INVALID: {
		code: 'USER_NAME_INVALID',
		message: 'The name is not valid',
	},
	PASSKEY_NAME_INVALID: {
		code: 'PASSKEY_NAME_INVALID',
		message: 'The passkey name is not valid',
	},
} as const;
