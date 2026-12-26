/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EditorView } from '@codemirror/view';

export const EnvEditorMode = { Text: 'text', Table: 'table' } as const;

export type EnvEditorMode = (typeof EnvEditorMode)[keyof typeof EnvEditorMode];

export type EnvEditorHeight = 'fill' | 'content';

interface EnvEditorStateOptions {
	baseline: () => string;
	readOnly: () => boolean;
	onSave: (value: string) => Promise<unknown>;
}

export class EnvEditorState {
	value = $state('');
	mode = $state<EnvEditorMode>(EnvEditorMode.Text);
	revealed = $state(false);
	pending = $state(false);
	view: EditorView | null = $state.raw(null);
	insertInTable: ((text: string) => void) | null = null;

	readonly #options: EnvEditorStateOptions;

	constructor(options: EnvEditorStateOptions) {
		this.#options = options;
	}

	get baseline(): string {
		return this.#options.baseline();
	}

	get editable(): boolean {
		return this.revealed || this.baseline === '';
	}

	get readOnly(): boolean {
		return this.#options.readOnly();
	}

	get dirty(): boolean {
		return !this.readOnly && this.value !== this.baseline;
	}

	get canSave(): boolean {
		return this.dirty && !this.pending;
	}

	toggleMode = (): void => {
		this.mode =
			this.mode === EnvEditorMode.Text
				? EnvEditorMode.Table
				: EnvEditorMode.Text;
	};

	toggleReveal = (): void => {
		this.revealed = !this.revealed;
	};

	insertAtCursor = (text: string): void => {
		if (this.readOnly || this.pending) return;
		if (this.mode === EnvEditorMode.Table) {
			this.insertInTable?.(text);
			return;
		}
		const view = this.view;
		if (!view) return;
		this.revealed = true;
		const { from, to } = view.state.selection.main;
		view.dispatch({
			changes: { from, to, insert: text },
			selection: { anchor: from + text.length },
		});
		view.focus();
	};

	discard = (): void => {
		this.value = this.baseline;
	};

	save = async (): Promise<void> => {
		if (!this.canSave) return;
		this.pending = true;
		await Promise.allSettled([this.#options.onSave(this.value)]);
		this.pending = false;
	};
}
