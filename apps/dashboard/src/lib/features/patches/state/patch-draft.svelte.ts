/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ServicePatch, ServicePatchType } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { inlineFailureMutation } from '#lib/api/client/mutation-meta.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { saveServicePatchMutationOptions } from '#lib/api/services/patches.ts';
import {
	fromEditorText,
	toEditorText,
} from '#lib/features/workloads/lib/files/file-edit.ts';

export interface PatchDraftSource {
	readonly serviceId: string;
	readonly filePath: string;
	readonly content: string;
	readonly patch: ServicePatch | null;
	readonly isNewFile: boolean;
}

export class PatchDraft {
	readonly #source: PatchDraftSource;
	readonly #save;

	#patch = $state.raw<ServicePatch | null>(null);
	#content = $state.raw('');
	text = $state('');
	saving = $state(false);
	failure = $state.raw<SnapflowError | null>(null);

	readonly #baseline = $derived(toEditorText(this.#content));
	readonly dirty = $derived(this.text !== this.#baseline);
	readonly canSave = $derived.by(
		() =>
			!this.saving &&
			(this.dirty || (this.#source.isNewFile && this.#patch === null))
	);

	constructor(source: PatchDraftSource) {
		this.#source = source;
		this.#patch = source.patch;
		this.#content = source.content;
		this.text = toEditorText(source.content);
		this.#save = createMutation(() =>
			inlineFailureMutation(saveServicePatchMutationOptions(source.serviceId))
		);
	}

	get filePath(): string {
		return this.#source.filePath;
	}

	discard = (): void => {
		this.text = this.#baseline;
	};

	save = async (): Promise<void> => {
		if (!this.canSave) return;
		this.saving = true;
		this.failure = null;
		try {
			const saved = await this.#send(fromEditorText(this.text, this.#content));
			this.#patch = saved;
			this.#content = saved.content ?? this.text;
			this.discard();
		} catch (error) {
			this.failure = SnapflowError.fromUnknown(error);
		} finally {
			this.saving = false;
		}
	};

	#send(content: string): Promise<ServicePatch> {
		const { filePath, isNewFile } = this.#source;
		const newType = isNewFile
			? ServicePatchType.Create
			: ServicePatchType.Update;
		return this.#save.mutateAsync({
			current: this.#patch,
			body: { type: this.#patch?.type ?? newType, filePath, content },
		});
	}
}
