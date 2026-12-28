/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const USER_ACCESS_EMAIL = {
	WAITLISTED: {
		noticeKey: 'waitlisted',
		subject: "You're on the Snapflow waitlist",
		heading: "You're on the list",
		paragraphs: [
			'Thanks for signing up for Snapflow. We are letting people in a few at a time so every new account gets a good start.',
			'Your spot is saved. There is nothing else to do for now.',
		],
		note: "We'll email this address as soon as your account is ready.",
	},
	PENDING_REMINDER: {
		noticeKey: 'waitlist-reminder',
		subject: 'Still interested in Snapflow?',
		heading: 'Still interested?',
		paragraphs: [
			'You joined the Snapflow waitlist a while ago and we have not been able to let you in yet.',
			'We only keep waitlisted accounts for a limited time. If we cannot let you in within about a month, we will delete your waitlisted account and this email address from our records.',
		],
		note: 'If you are still interested, there is nothing to do: your spot stays saved until then. You are welcome to sign up again later.',
	},
	APPROVED: {
		noticeKey: 'approved',
		subject: 'Your Snapflow account is ready',
		heading: "You're in",
		paragraphs: [
			'Thanks for waiting. Your Snapflow account is approved, so you can sign in now.',
		],
		note: 'Sign in with the same email address or account you signed up with.',
		actionLabel: 'Sign in',
		actionPath: 'login',
	},
} as const;

export type UserAccessNoticeKind = keyof typeof USER_ACCESS_EMAIL;

export const UserAccessNoticeEvents = {
	NOTICE: 'user.access.notice',
} as const;
