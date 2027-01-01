/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import CircleAlert from '@lucide/svelte/icons/circle-alert';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import Info from '@lucide/svelte/icons/info';
import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
import { getContext, setContext } from 'svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';

export type NoticeTone = 'info' | 'warning' | 'error' | 'success';

export interface NoticeToneStyle {
	icon: IconComponent;
	toneClass: string;
}

export const NOTICE_TONE_STYLES = {
	info: { icon: Info, toneClass: '[--tone:var(--text-muted)]' },
	success: { icon: CircleCheck, toneClass: '[--tone:var(--success)]' },
	warning: { icon: TriangleAlert, toneClass: '[--tone:var(--warning)]' },
	error: { icon: CircleAlert, toneClass: '[--tone:var(--error)]' },
} as const satisfies Record<NoticeTone, NoticeToneStyle>;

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
