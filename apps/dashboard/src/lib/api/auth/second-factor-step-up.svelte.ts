/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SecondFactorPurpose } from './second-factor.ts';

type SecondFactorPrompt = (purpose: SecondFactorPurpose) => Promise<boolean>;

class SecondFactorStepUp {
	active = $state(false);
	#prompt: SecondFactorPrompt | null = null;
	#pending: Promise<boolean> | null = null;

	present = (prompt: SecondFactorPrompt): void => {
		this.#prompt = prompt;
	};

	request = (purpose: SecondFactorPurpose): Promise<boolean> => {
		if (this.#pending !== null) return this.#pending;
		if (this.#prompt === null) return Promise.resolve(false);
		this.active = true;
		this.#pending = this.#prompt(purpose).finally(() => {
			this.#pending = null;
			this.active = false;
		});
		return this.#pending;
	};
}

export const secondFactorStepUp = new SecondFactorStepUp();
