/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NotificationTone } from '../constants/notification-copy.constants';

export interface NotificationField {
	readonly name: string;
	readonly value: string;
	readonly emoji: string;
}

export interface NotificationLink {
	readonly label: string;
	readonly url: string;
}

export interface NotificationContent {
	readonly title: string;
	readonly emoji: string;
	readonly tone: NotificationTone;
	readonly occurredAt: Date;
	readonly fields: readonly NotificationField[];
	readonly status: string | null;
	readonly errorMessage: string | null;
	readonly link: NotificationLink | null;
	readonly footer: string;
	readonly emailSubject: string;
	readonly summary: string;
	readonly ntfyTags: string;
	readonly custom: Readonly<Record<string, unknown>>;
	readonly message: string | null;
}

export interface ChannelRequest {
	readonly url: string;
	readonly headers: Readonly<Record<string, string>>;
	readonly body: string;
}

export interface NotificationContext {
	readonly dashboardUrl: string | undefined;
	readonly organizationId: string;
}
