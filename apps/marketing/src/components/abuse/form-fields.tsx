/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	InputHTMLAttributes,
	ReactNode,
	SelectHTMLAttributes,
	TextareaHTMLAttributes,
} from 'react';
import { useId } from 'react';

const CONTROL =
	'w-full rounded-xl border border-border-control bg-surface-3 px-4 py-3 text-base text-(--text-primary) shadow-(--shadow-subtle) transition-[border-color,box-shadow,background-color] duration-(--motion-quick) placeholder:text-(--text-subtle) focus-visible:border-accent md:text-sm';

const LABEL = 'font-medium text-meta text-(--text-primary)';

type ControlAttributes = { id: string; 'aria-describedby'?: string };

function FieldShell({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: string;
	children: (control: ControlAttributes) => ReactNode;
}) {
	const id = useId();
	const hintId = `${id}-hint`;
	return (
		<div className="flex flex-col gap-2">
			<label htmlFor={id} className={LABEL}>
				{label}
			</label>
			{children({ id, 'aria-describedby': hint ? hintId : undefined })}
			{hint ? (
				<p id={hintId} className="text-sm text-(--text-muted)">
					{hint}
				</p>
			) : null}
		</div>
	);
}

export function TextField({
	label,
	hint,
	...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
	return (
		<FieldShell label={label} hint={hint}>
			{(control) => <input className={CONTROL} {...control} {...props} />}
		</FieldShell>
	);
}

export function TextAreaField({
	label,
	hint,
	...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
	label: string;
	hint?: string;
}) {
	return (
		<FieldShell label={label} hint={hint}>
			{(control) => (
				<textarea
					className={`${CONTROL} min-h-32 resize-y`}
					{...control}
					{...props}
				/>
			)}
		</FieldShell>
	);
}

export function SelectField({
	label,
	options,
	...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> & {
	label: string;
	options: readonly { value: string; label: string }[];
}) {
	return (
		<FieldShell label={label}>
			{(control) => (
				<select className={CONTROL} {...control} {...props}>
					{options.map((option) => (
						<option key={option.value} value={option.value}>
							{option.label}
						</option>
					))}
				</select>
			)}
		</FieldShell>
	);
}

export function CheckboxField({
	children,
	...props
}: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
	return (
		<label className="flex min-h-6 items-start gap-3 text-sm text-(--text-body)">
			<input
				type="checkbox"
				className="mt-1.5 size-4 shrink-0 accent-(--accent-fill)"
				{...props}
			/>
			<span>{children}</span>
		</label>
	);
}

export function FormError({ message }: { message: string | null }) {
	return message ? (
		<p
			role="alert"
			className="border-(--text-error) border-l-2 pl-3 text-sm text-(--text-primary)"
		>
			{message}
		</p>
	) : null;
}

export function FieldGroup({
	legend,
	active,
	children,
}: {
	legend: string;
	active: boolean;
	children: ReactNode;
}) {
	return (
		<fieldset
			hidden={!active}
			disabled={!active}
			className="flex flex-col gap-6 rounded-2xl border border-border p-6 max-md:p-4"
		>
			<legend className={`${LABEL} px-2`}>{legend}</legend>
			{children}
		</fieldset>
	);
}
