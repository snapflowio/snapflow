/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateConsole } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import type { SandboxToolboxClient } from '#lib/api/sandboxes/toolbox.ts';
import { templateConsoleMutationOptions } from '#lib/api/templates.ts';
import { templateConsoleCommand } from '#lib/features/templates/lib/template-console.ts';

const MAXIMUM_ENTRIES = 50;

export interface DeploymentConsoleEntry {
	id: number;
	command: string;
	output: string;
	exitCode: number | null;
}

export class DeploymentConsole {
	command = $state('');
	entries = $state.raw<readonly DeploymentConsoleEntry[]>([]);
	readonly #run;
	readonly #definition: () => TemplateConsole | null | undefined;
	#nextId = 0;

	constructor(
		toolbox: () => SandboxToolboxClient,
		definition: () => TemplateConsole | null | undefined
	) {
		this.#definition = definition;
		this.#run = createMutation(() => templateConsoleMutationOptions(toolbox()));
	}

	get running(): boolean {
		return this.#run.isPending;
	}

	submit = (event: SubmitEvent): void => {
		event.preventDefault();
		const command = this.command.trim();
		if (!command || this.running) return;
		this.#run.mutate(templateConsoleCommand(this.#definition(), command), {
			onSuccess: (result) => {
				this.#append({
					command,
					output: result.result,
					exitCode: result.exitCode,
				});
				this.command = '';
			},
			onError: (error) =>
				this.#append({ command, output: error.message, exitCode: null }),
		});
	};

	clear = (): void => {
		this.entries = [];
	};

	#append(entry: Omit<DeploymentConsoleEntry, 'id'>): void {
		this.#nextId += 1;
		this.entries = [...this.entries, { ...entry, id: this.#nextId }].slice(
			-MAXIMUM_ENTRIES
		);
	}
}
