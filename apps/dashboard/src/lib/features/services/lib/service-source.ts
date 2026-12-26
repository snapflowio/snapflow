/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Snippet } from 'svelte';
import { APPLIES_ON_DEPLOY_NOTE } from './service-settings.ts';

export interface SourceCardState {
	canWrite: boolean;
	active: boolean;
	picker: Snippet;
	note: string;
}

export function sourceNote(saved: string | null, selected: string): string {
	return saved === null || saved === selected
		? APPLIES_ON_DEPLOY_NOTE
		: `Saving switches the source from ${saved} to ${selected} on the next deploy`;
}
