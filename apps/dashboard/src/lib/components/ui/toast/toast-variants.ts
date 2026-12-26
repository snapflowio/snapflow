/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Bell from '@lucide/svelte/icons/bell';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import { NOTICE_TONE_STYLES } from '#lib/components/ui/notice-tone.ts';
import type { ToastVariant } from './toast-model.ts';

export type ToastIndicator =
	| { kind: 'icon'; icon: IconComponent; iconColor: string }
	| { kind: 'spinner' };

export const VARIANT_INDICATOR = {
	default: { kind: 'icon', icon: Bell, iconColor: 'text-(--text-muted)' },
	loading: { kind: 'spinner' },
	info: { kind: 'icon', ...NOTICE_TONE_STYLES.info },
	success: { kind: 'icon', ...NOTICE_TONE_STYLES.success },
	warning: { kind: 'icon', ...NOTICE_TONE_STYLES.warning },
	error: { kind: 'icon', ...NOTICE_TONE_STYLES.error },
} as const satisfies Record<ToastVariant, ToastIndicator>;

export const IMPORTANT_VARIANTS: ReadonlySet<ToastVariant> = new Set(['error']);
