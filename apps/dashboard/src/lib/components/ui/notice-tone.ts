/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getContext, setContext } from 'svelte';

export type NoticeTone = 'info' | 'warning' | 'error' | 'success';

const NOTICE_TONE_KEY = Symbol('notice-tone');

type NoticeToneReader = () => NoticeTone;

export function setNoticeTone(read: NoticeToneReader): void {
	setContext(NOTICE_TONE_KEY, read);
}

export function getNoticeTone(): NoticeToneReader | undefined {
	return getContext<NoticeToneReader | undefined>(NOTICE_TONE_KEY);
}

export type NoticeRole = 'alert' | 'status';

export function noticeRole(tone: NoticeTone): NoticeRole {
	return tone === 'error' ? 'alert' : 'status';
}
