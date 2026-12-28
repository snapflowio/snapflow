/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { tick } from 'svelte';

const CONTROL_SELECTOR =
	':is(button, input, select, textarea):not(:disabled, [tabindex="-1"]), a[href]';

export async function focusFirstControl(
	container: HTMLElement | null | undefined
): Promise<void> {
	await tick();
	if (!container) return;
	Array.from(container.querySelectorAll<HTMLElement>(CONTROL_SELECTOR))
		.find((control) => control !== document.activeElement)
		?.focus();
}
