/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isSafeDisplayString } from '@snapflow/schemas/common/refinements/safe-display-string.refinement';
import {
	registerDecorator,
	ValidationOptions,
	ValidatorConstraint,
	ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ async: false })
class IsSafeDisplayStringConstraint implements ValidatorConstraintInterface {
	validate(value: unknown): boolean {
		if (value === undefined || value === null) {
			return true;
		}

		return typeof value === 'string' && isSafeDisplayString(value);
	}

	defaultMessage(args?: import('class-validator').ValidationArguments): string {
		const field = args?.property ?? 'Value';
		return `${field} must not contain HTML tags, URLs, or control characters`;
	}
}

export function IsSafeDisplayString(
	validationOptions?: ValidationOptions
): PropertyDecorator {
	return (object: object, propertyName: string | symbol) => {
		registerDecorator({
			target: object.constructor,
			propertyName: propertyName as string,
			options: validationOptions,
			constraints: [],
			validator: IsSafeDisplayStringConstraint,
		});
	};
}
