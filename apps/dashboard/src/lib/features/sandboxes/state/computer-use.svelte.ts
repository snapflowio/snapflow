/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createMutation, createQuery } from '@tanstack/svelte-query';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import {
	COMPUTER_USE_ACTIVE_STATUS,
	COMPUTER_USE_UNAVAILABLE_CODE,
	computerUseStatusQueryOptions,
	startComputerUseMutationOptions,
} from '#lib/api/sandboxes/computer-use.ts';
import type { ToolboxClient } from '#lib/api/workloads/toolbox.ts';

export interface ComputerUseArgs {
	enabled: boolean;
	sandboxId: string;
	toolbox: ToolboxClient | null;
}

export class ComputerUse {
	readonly #enabled: boolean;
	readonly #status;
	readonly #start;

	constructor(args: () => ComputerUseArgs) {
		this.#enabled = $derived(args().enabled && args().toolbox !== null);
		this.#status = createQuery(() => ({
			...computerUseStatusQueryOptions(args().toolbox, args().sandboxId),
			enabled: this.#enabled,
		}));
		this.#start = createMutation(() => ({
			...startComputerUseMutationOptions(args().toolbox),
			onSuccess: async () => {
				await this.#status.refetch();
			},
		}));
	}

	get active(): boolean {
		return this.#status.data === COMPUTER_USE_ACTIVE_STATUS;
	}

	get error(): Error | null {
		return this.#status.error ?? this.#start.error;
	}

	get unavailable(): boolean {
		return (
			this.error !== null &&
			SnapflowError.fromUnknown(this.error).code ===
				COMPUTER_USE_UNAVAILABLE_CODE
		);
	}

	get isPending(): boolean {
		return (this.#enabled && this.#status.isPending) || this.#start.isPending;
	}

	retry = async (): Promise<void> => {
		this.#start.reset();
		await this.#status.refetch();
	};

	start = (): void => {
		this.#start.mutate();
	};
}
