/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FullJitterBackoff } from '../../../common/utils/concurrency/full-jitter-backoff.util';

export const EMAIL_DELIVERY = Symbol('EMAIL_DELIVERY');

export const EMAIL_PRODUCT_NAME = 'Snapflow';

export const EMAIL_WEBSITE_PATHS = {
	mark: '/email/snapflow-mark.png',
	dither: '/email/dither-band.png',
	docs: '/docs',
	terms: '/terms',
	privacy: '/privacy',
} as const;

export const EMAIL_FONTS = [
	{
		family: 'Funnel Display',
		path: '/email/fonts/FunnelDisplay-latin.woff2',
		weight: '300 800',
	},
	{
		family: 'Instrument Sans',
		path: '/email/fonts/InstrumentSans-latin.woff2',
		weight: '400 700',
	},
	{
		family: 'Chivo Mono',
		path: '/email/fonts/ChivoMono-latin.woff2',
		weight: '400 800',
	},
] as const;

export const EMAIL_MARK_SIZE_PIXELS = 24;

export const EMAIL_DITHER_SIZE_PIXELS = { width: 558, height: 36 } as const;

export const EMAIL_COLORS = {
	page: '#0a0a0a',
	card: '#121211',
	codeSurface: '#1b1b1a',
	border: '#242423',
	heading: '#f0ede6',
	qualifier: '#9a9893',
	body: '#cfccc6',
	muted: '#9a9893',
	subtle: '#8f8d89',
	link: '#b385ef',
	primary: '#8b4fd6',
	onPrimary: '#ffffff',
} as const;

export const EMAIL_HEADING_FONT_STACK =
	'"Funnel Display", "Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

export const EMAIL_FONT_STACK =
	'"Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const EMAIL_MONO_FONT_STACK =
	'"Chivo Mono", SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

export const EMAIL_CATEGORY = {
	ONE_TIME_CODE: 'one-time-code',
	ORGANIZATION_INVITATION: 'organization-invitation',
	PRICE_INCREASE: 'price-increase',
	BILLING_NOTICE: 'billing-notice',
	HOST_NOTICE: 'host-notice',
	DELIVERY_NOTICE: 'delivery-notice',
	LIMITS_NOTICE: 'limits-notice',
	ABUSE_NOTICE: 'abuse-notice',
	SANDBOX_NOTICE: 'sandbox-notice',
	ABUSE_REPORT: 'abuse-report',
	ACCESS_NOTICE: 'access-notice',
	SUPPORT_ACCESS_NOTICE: 'support-access-notice',
	ACCOUNT_NOTICE: 'account-notice',
	CHANNEL_NOTIFICATION: 'channel-notification',
	CONSUMER_CONTRACT: 'consumer-contract',
	LEGAL_NOTICE: 'legal-notice',
} as const;

export type EmailCategory =
	(typeof EMAIL_CATEGORY)[keyof typeof EMAIL_CATEGORY];

export type NoticeEmailCategory =
	| typeof EMAIL_CATEGORY.BILLING_NOTICE
	| typeof EMAIL_CATEGORY.HOST_NOTICE
	| typeof EMAIL_CATEGORY.DELIVERY_NOTICE
	| typeof EMAIL_CATEGORY.LIMITS_NOTICE
	| typeof EMAIL_CATEGORY.ABUSE_NOTICE
	| typeof EMAIL_CATEGORY.SANDBOX_NOTICE
	| typeof EMAIL_CATEGORY.ACCESS_NOTICE
	| typeof EMAIL_CATEGORY.SUPPORT_ACCESS_NOTICE
	| typeof EMAIL_CATEGORY.ACCOUNT_NOTICE
	| typeof EMAIL_CATEGORY.CHANNEL_NOTIFICATION
	| typeof EMAIL_CATEGORY.CONSUMER_CONTRACT
	| typeof EMAIL_CATEGORY.LEGAL_NOTICE;

export const EMAIL_TAG_NAME = {
	CATEGORY: 'category',
	PURPOSE: 'purpose',
} as const;

export const EMAIL_THREAD_HEADER = 'X-Entity-Ref-ID';

export const EMAIL_DELIVERY_POLICY: Readonly<{
	maxAttempts: number;
	backoff: FullJitterBackoff;
}> = {
	maxAttempts: 3,
	backoff: { baseMilliseconds: 250, capMilliseconds: 2000 },
};

export const RETRYABLE_RESEND_ERRORS: ReadonlySet<string> = new Set([
	'rate_limit_exceeded',
	'concurrent_idempotent_requests',
	'application_error',
	'internal_server_error',
]);

export const ALREADY_SENT_RESEND_ERROR = 'invalid_idempotent_request';

export const FIRST_SERVER_ERROR_STATUS = 500;

export const ONE_TIME_CODE_PURPOSE = {
	SIGN_IN: 'sign-in',
	EMAIL_VERIFICATION: 'email-verification',
	EMAIL_CHANGE: 'email-change',
	EMAIL_CHANGE_CONFIRMATION: 'email-change-confirmation',
} as const;

export type OneTimeCodePurpose =
	(typeof ONE_TIME_CODE_PURPOSE)[keyof typeof ONE_TIME_CODE_PURPOSE];

export const ONE_TIME_CODE_COPY: Record<
	OneTimeCodePurpose,
	{
		subject: string;
		preview: string;
		heading: string;
		qualifier: string;
		ignoreNote: string;
	}
> = {
	[ONE_TIME_CODE_PURPOSE.SIGN_IN]: {
		subject: 'Your Snapflow sign-in code',
		preview: 'Use this code to sign in to Snapflow.',
		heading: 'Sign in to Snapflow',
		qualifier: 'Enter this code on the sign-in page.',
		ignoreNote:
			'If you did not try to sign in, you can ignore this email. Nobody can sign in without the code.',
	},
	[ONE_TIME_CODE_PURPOSE.EMAIL_VERIFICATION]: {
		subject: 'Verify your email for Snapflow',
		preview: 'Use this code to verify your email address.',
		heading: 'Verify your email',
		qualifier: 'Enter this code in Snapflow.',
		ignoreNote:
			'If you did not request this, you can ignore this email and the address stays unverified.',
	},
	[ONE_TIME_CODE_PURPOSE.EMAIL_CHANGE]: {
		subject: 'Confirm your new email for Snapflow',
		preview: 'Use this code to make this your Snapflow sign-in email.',
		heading: 'Confirm your new email',
		qualifier: 'Enter this code in Snapflow to finish changing your email.',
		ignoreNote:
			'If you did not request this, you can ignore this email. The account email only changes with this code.',
	},
	[ONE_TIME_CODE_PURPOSE.EMAIL_CHANGE_CONFIRMATION]: {
		subject: 'Confirm the email change on your Snapflow account',
		preview: 'Someone asked to change the sign-in email of your account.',
		heading: 'Confirm your email change',
		qualifier: 'Enter this code in Snapflow to approve the new email.',
		ignoreNote:
			'If you did not ask to change your email, do not share this code and sign in to check your account security.',
	},
};

export const ORGANIZATION_NOTICE_FOOTER =
	'You received this email because you own or manage this organization.';

export const ACCOUNT_NOTICE_FOOTER =
	'You received this email because it was the sign-in email of a Snapflow account.';

export const ACCESS_NOTICE_FOOTER =
	'You received this email because this address signed up for Snapflow.';

export const CHANNEL_NOTIFICATION_FOOTER =
	'You received this email because a notification channel of this organization sends to this address.';

export const ABUSE_REPORT_FOOTER =
	'You received this email because you reported content to Snapflow.';
