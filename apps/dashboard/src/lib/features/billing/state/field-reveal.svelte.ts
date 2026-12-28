/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

type FieldValues<TField extends string> = Readonly<Record<TField, string>>;

export class FieldReveal<TField extends string> {
	readonly #values: () => FieldValues<TField>;
	#baseline = $state.raw<FieldValues<TField> | null>(null);
	#attempted = $state(false);

	readonly dirty = $derived.by(() => {
		const baseline = this.#baseline;
		if (!baseline) return false;
		const values = this.#values();
		return (Object.keys(values) as TField[]).some(
			(field) => values[field] !== baseline[field]
		);
	});

	constructor(values: () => FieldValues<TField>) {
		this.#values = values;
	}

	reset = (): void => {
		this.#baseline = { ...this.#values() };
		this.#attempted = false;
	};

	attempt = (): void => {
		this.#attempted = true;
	};

	shown = (field: TField, error: string | null | undefined): string | null => {
		if (!error) return null;
		return this.#attempted || this.#baseline?.[field] !== this.#values()[field]
			? error
			: null;
	};
}
