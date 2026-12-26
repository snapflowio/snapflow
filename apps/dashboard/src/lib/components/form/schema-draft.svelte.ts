/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type * as z from 'zod';

type DraftSchema = z.ZodObject;

export type DraftField<Schema extends DraftSchema> = Extract<
	keyof z.input<Schema>,
	string
>;

export type DraftErrors<Schema extends DraftSchema> = Partial<
	Record<DraftField<Schema>, string>
>;

interface RejectedValue {
	value: unknown;
	message: string;
}

function comparable(value: unknown): unknown {
	return typeof value === 'string' ? value.trim() : value;
}

export class SchemaDraft<Schema extends DraftSchema, Body> {
	values = $state<z.input<Schema>>() as z.input<Schema>;
	readonly #schema: Schema;
	readonly #body: (data: z.output<Schema>) => Body;
	readonly #fields: readonly DraftField<Schema>[];
	#initial = $state.raw<z.input<Schema>>() as z.input<Schema>;
	#validated = $state.raw<ReadonlySet<DraftField<Schema>>>(new Set());
	#rejected = $state.raw<ReadonlyMap<DraftField<Schema>, RejectedValue>>(
		new Map()
	);

	constructor(
		schema: Schema,
		body: (data: z.output<Schema>) => Body,
		initial: z.input<Schema>
	) {
		this.#schema = schema;
		this.#body = body;
		this.#fields = Object.keys(schema.shape) as DraftField<Schema>[];
		this.#initial = initial;
		this.values = { ...initial };
	}

	readonly dirty = $derived.by(() =>
		this.#fields.some((field) => this.#edited(field))
	);

	readonly errors: DraftErrors<Schema> = $derived.by(() => {
		const errors: DraftErrors<Schema> = {};
		for (const [field, rejected] of this.#rejected) {
			if (this.values[field] === rejected.value) {
				errors[field] = rejected.message;
			}
		}
		if (this.#validated.size === 0) return errors;
		const result = this.#schema.safeParse(this.values);
		if (result.success) return errors;
		for (const issue of result.error.issues) {
			const [key] = issue.path;
			const field = this.#fields.find((candidate) => candidate === key);
			if (field && this.#validated.has(field)) errors[field] ??= issue.message;
		}
		return errors;
	});

	rebase(values: z.input<Schema>): void {
		this.#initial = values;
		this.values = { ...values };
		this.#clear();
	}

	adopt(latest: z.input<Schema>): void {
		for (const field of this.#fields) {
			if (!this.#edited(field)) this.values[field] = latest[field];
		}
		this.#initial = latest;
		this.#clear();
	}

	discard = (): void => {
		this.values = { ...this.#initial };
		this.#clear();
	};

	commit(): void {
		this.#initial = { ...this.values };
		this.#clear();
	}

	validateFields(fields: readonly DraftField<Schema>[]): boolean {
		this.#validated = new Set([...this.#validated, ...fields]);
		return fields.every((field) => this.errors[field] === undefined);
	}

	validate(): Body | null {
		this.#validated = new Set(this.#fields);
		const result = this.#schema.safeParse(this.values);
		return result.success ? this.#body(result.data) : null;
	}

	reject(errors: DraftErrors<Schema>): readonly DraftField<Schema>[] {
		const rejected = new Map<DraftField<Schema>, RejectedValue>();
		for (const field of this.#fields) {
			const message = errors[field];
			if (message !== undefined) {
				rejected.set(field, { value: this.values[field], message });
			}
		}
		this.#rejected = rejected;
		return [...rejected.keys()];
	}

	#edited(field: DraftField<Schema>): boolean {
		return comparable(this.values[field]) !== comparable(this.#initial[field]);
	}

	#clear(): void {
		this.#validated = new Set();
		this.#rejected = new Map();
	}
}
