/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { ResourceQuickFilterField } from './resource-filter-panel.svelte';

export function passesFilter<T>(selected: readonly T[], value: T): boolean {
	return selected.length === 0 || selected.includes(value);
}

export function uniqueOptions(options: readonly ChipOption[]): ChipOption[] {
	return [
		...new Map(options.map((option) => [option.value, option])).values(),
	].sort((left, right) => left.label.localeCompare(right.label));
}

export function quickFilterTags(
	fields: readonly ResourceQuickFilterField[]
): ResourceFilterTag[] {
	return fields.flatMap((field) =>
		field.options
			.filter(({ value }) => field.values.includes(value))
			.map(({ label, value }) => ({
				field: field.label,
				value: label,
				onRemove: () =>
					field.onChange(field.values.filter((item) => item !== value)),
			}))
	);
}
