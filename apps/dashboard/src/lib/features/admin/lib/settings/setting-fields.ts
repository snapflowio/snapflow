/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Settings, UpdateSettings } from '@snapflow/api-client';
import type * as z from 'zod';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { KeysOfType } from '#lib/utils/type-utils.ts';
import type { SettingUnit } from './setting-units.ts';

type QuantitySettingKey = KeysOfType<UpdateSettings, number>;
type TextSettingKey = KeysOfType<UpdateSettings, string>;

export interface SettingFormat {
	message: string;
	schema: z.ZodType<string>;
}

interface QuantitySettingField {
	hint?: string;
	kind: 'quantity';
	label: string;
	name: QuantitySettingKey;
	unit: SettingUnit;
}

interface TextSettingField {
	format?: SettingFormat;
	hint?: string;
	kind: 'text';
	label: string;
	name: TextSettingKey;
	optional?: boolean;
	placeholder?: string;
}

interface ChoiceSettingField {
	kind: 'choice';
	label: string;
	name: TextSettingKey;
	options: readonly ChipOption[];
}

export type SettingField =
	| ChoiceSettingField
	| QuantitySettingField
	| TextSettingField;

export interface SettingsSection {
	fields: readonly SettingField[];
	note: string;
	title: string;
}

type SettingFormValues = Record<string, string>;

export function quantitySetting(
	name: QuantitySettingKey,
	label: string,
	unit: SettingUnit,
	hint?: string
): SettingField {
	return { kind: 'quantity', name, label, unit, hint };
}

export function settingFormValues(
	settings: Settings,
	fields: readonly SettingField[]
): SettingFormValues {
	return Object.fromEntries(
		fields.map((field) => [field.name, String(settings[field.name] ?? '')])
	);
}

function apiValue(field: SettingField, value: string): number | string | null {
	if (field.kind === 'quantity') return Number(value);
	const trimmed = value.trim();
	return field.kind === 'text' && field.optional && !trimmed ? null : trimmed;
}

export function changedSettings(
	fields: readonly SettingField[],
	initial: SettingFormValues,
	values: SettingFormValues
): UpdateSettings {
	return Object.fromEntries(
		fields.flatMap((field) => {
			const value = values[field.name];
			return value === undefined || value === initial[field.name]
				? []
				: [[field.name, apiValue(field, value)]];
		})
	);
}
