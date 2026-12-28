/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';

export interface PaymentStatus {
	label: string;
	shape: StatusRingShape;
	tone: StatusRingTone;
	live?: boolean;
}

export const PAYMENT_OFF: PaymentStatus = {
	label: 'Off',
	shape: 'empty',
	tone: 'neutral',
};

export function withNote(
	note: string | null,
	info: string | undefined
): string | undefined {
	if (!note) return info;
	return info ? `${note} ${info}` : note;
}
