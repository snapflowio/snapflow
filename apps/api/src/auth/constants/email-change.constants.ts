/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
export const EMAIL_CHANGE_FIELD = {
	NEW_EMAIL: 'newEmail',
	CURRENT_EMAIL_OTP: 'otp',
} as const;

export const CURRENT_EMAIL_OTP_TYPE = 'email-verification';

export const EMAIL_CHANGE_NOTICE = {
	noticeKeyPrefix: 'email-change',
	subject: 'Your Snapflow sign-in email was changed',
	heading: 'Your sign-in email was changed',
	paragraph: (newEmail: string) =>
		`The sign-in email of your Snapflow account is now ${newEmail}. Sign-in codes and account notices go to that address from now on.`,
	note: `If you did not make this change, contact ${SUPPORT_EMAIL} right away so we can secure your account.`,
} as const;
