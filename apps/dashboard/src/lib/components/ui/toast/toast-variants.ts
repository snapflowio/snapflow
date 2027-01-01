/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { NoticeTone } from '#lib/components/ui/notice-tone.ts';
import Bell from '~icons/keyline-icons/bell-two-tone';
import type { ToastVariant } from './toast-model.ts';

export interface ToastIndicator {
	tone: NoticeTone;
	icon?: IconComponent;
	busy?: boolean;
}

export const VARIANT_INDICATOR: Record<ToastVariant, ToastIndicator> = {
	default: { tone: 'info', icon: Bell },
	loading: { tone: 'info', busy: true },
	info: { tone: 'info' },
	success: { tone: 'success' },
	warning: { tone: 'warning' },
	error: { tone: 'error' },
};

export const IMPORTANT_VARIANTS: ReadonlySet<ToastVariant> = new Set(['error']);
