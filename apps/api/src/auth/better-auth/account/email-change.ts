/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { APIError, dispatchAuthEndpoint } from 'better-auth/api';
import { stringField } from '../../../common/utils/string-field.util';
import {
	ACCOUNT_NOTICE_FOOTER,
	EMAIL_CATEGORY,
	ONE_TIME_CODE_PURPOSE,
} from '../../../infra/email/constants/email.constants';
import { EmailDeliveryError } from '../../../infra/email/exceptions/email-delivery.exception';
import type { EmailService } from '../../../infra/email/services/email.service';
import { AUTH_ERROR } from '../../constants/auth-errors.constants';
import {
	CURRENT_EMAIL_OTP_TYPE,
	EMAIL_CHANGE_FIELD,
	EMAIL_CHANGE_NOTICE,
} from '../../constants/email-change.constants';
import { sendOneTimeCodeEmail } from '../email/one-time-code-sender';
import {
	type AuthMiddlewareContext,
	resolveRequestSession,
} from '../hooks/request-session';
import { hasSessionSecondFactor } from '../hooks/session-second-factor';
import { assertPermanentEmail } from './disposable-email';

const EMAIL_OTP_PLUGIN_ID = 'email-otp';

const emailChangeLogger = new Logger('EmailChange');

export interface EmailChangeDependencies {
	emailService: Pick<EmailService, 'sendOneTimeCode' | 'sendNotice'>;
}

export function assertNewEmailPermanent(context: AuthMiddlewareContext): void {
	const newEmail = stringField(context.body, EMAIL_CHANGE_FIELD.NEW_EMAIL);
	if (newEmail) assertPermanentEmail(newEmail);
}

export async function authorizeEmailChangeRequest(
	context: AuthMiddlewareContext,
	{ emailService }: EmailChangeDependencies
) {
	assertNewEmailPermanent(context);
	if (stringField(context.body, EMAIL_CHANGE_FIELD.CURRENT_EMAIL_OTP)) return;
	const session = await resolveRequestSession(context);
	if (!session) return;
	const otp = await createCurrentEmailOtp(context, session.user.email);
	if (await hasSessionSecondFactor(context, session)) {
		return {
			context: {
				body: { ...context.body, [EMAIL_CHANGE_FIELD.CURRENT_EMAIL_OTP]: otp },
			},
		};
	}
	await sendOneTimeCodeEmail(emailService, {
		email: session.user.email,
		otp,
		purpose: ONE_TIME_CODE_PURPOSE.EMAIL_CHANGE_CONFIRMATION,
	});
	throw APIError.from(
		'FORBIDDEN',
		AUTH_ERROR.EMAIL_CHANGE_CONFIRMATION_REQUIRED
	);
}

export async function notifyPreviousEmail(
	context: AuthMiddlewareContext,
	{ emailService }: EmailChangeDependencies
): Promise<void> {
	const session = context.context.session;
	const newEmail = stringField(context.body, EMAIL_CHANGE_FIELD.NEW_EMAIL);
	if (!session || !newEmail) return;
	try {
		await emailService.sendNotice({
			category: EMAIL_CATEGORY.ACCOUNT_NOTICE,
			noticeId: `${EMAIL_CHANGE_NOTICE.noticeKeyPrefix}/${randomUUID()}`,
			recipient: session.user.email,
			subject: EMAIL_CHANGE_NOTICE.subject,
			heading: EMAIL_CHANGE_NOTICE.heading,
			paragraphs: [EMAIL_CHANGE_NOTICE.paragraph(newEmail.toLowerCase())],
			note: EMAIL_CHANGE_NOTICE.note,
			action: null,
			footerNote: ACCOUNT_NOTICE_FOOTER,
		});
	} catch (error) {
		if (!(error instanceof EmailDeliveryError)) throw error;
		emailChangeLogger.error(
			`The email change notice for user ${session.user.id} was not delivered: ${error.message}`
		);
	}
}

async function createCurrentEmailOtp(
	context: AuthMiddlewareContext,
	email: string
): Promise<string> {
	const plugin = context.context.getPlugin(EMAIL_OTP_PLUGIN_ID);
	if (!plugin) {
		throw new Error('The email OTP plugin is not registered');
	}
	const otp: unknown = await dispatchAuthEndpoint(
		plugin.endpoints.createVerificationOTP,
		{
			context: context.context,
			body: { email, type: CURRENT_EMAIL_OTP_TYPE },
		}
	);
	if (typeof otp !== 'string') {
		throw new Error('The email OTP plugin returned no code');
	}
	return otp;
}
