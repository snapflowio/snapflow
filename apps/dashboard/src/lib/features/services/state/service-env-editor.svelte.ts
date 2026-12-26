/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Service } from '@snapflow/api-client';
import { EnvEditorState } from '#lib/components/env-editor/env-editor.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import type { ServiceRecordDetail } from '#lib/features/services/lib/service-record.ts';
import { StoredText } from '#lib/features/services/state/stored-text.svelte.ts';

interface ServiceEnvEditorOptions<TRecord extends Service> {
	query: ServiceRecordDetail<TRecord>['query'];
	saved: (record: TRecord) => string | null;
	onSave: (value: string, expected: string) => Promise<unknown>;
}

export interface ServiceEnvEditor extends EnvEditorState {
	readonly text: StoredText;
}

export function createServiceEnvEditor<TRecord extends Service>({
	query,
	saved,
	onSave,
}: ServiceEnvEditorOptions<TRecord>): ServiceEnvEditor {
	const permission = getOrganizationPermission();
	const stored = () => (query.data ? saved(query.data) : null);
	const baseline = () => stored() ?? '';
	const editor = new EnvEditorState({
		baseline,
		readOnly: () =>
			stored() === null || !permission.can({ env_vars: ['write'] }),
		onSave: (value) => text.save(value, onSave),
	});
	const text: StoredText = new StoredText({
		query,
		stored: baseline,
		draft: () => editor.value,
		reset: editor.discard,
	});
	return Object.assign(editor, { text });
}
