/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SetMetadata } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { ApiSecurity, type SecurityRequirementObject } from '@nestjs/swagger';
import {
	ALL_AUTH_METHODS,
	AUTH_METHOD_SECURITY_SCHEME,
	AuthMethod,
} from '../constants/auth-method.constants';
import { PUBLIC_ENDPOINT_KEY } from './public-endpoint.decorator';

export { AuthMethod } from '../constants/auth-method.constants';

export const ALLOW_AUTH_METHODS_KEY = 'allowAuthMethods';

export function authMethodSecurity(
	methods: readonly AuthMethod[]
): SecurityRequirementObject[] {
	return ALL_AUTH_METHODS.filter((method) => methods.includes(method)).map(
		(method) => ({ [AUTH_METHOD_SECURITY_SCHEME[method]]: [] })
	);
}

function documentSecurity(
	methods: readonly AuthMethod[],
	target: object,
	propertyKey: string | symbol,
	descriptor: PropertyDescriptor
): void {
	for (const requirement of authMethodSecurity(methods)) {
		ApiSecurity(requirement)(target, propertyKey, descriptor);
	}
}

function inheritsClassMethods(route: PropertyDescriptor): boolean {
	return (
		typeof route.value === 'function' &&
		Reflect.hasMetadata(METHOD_METADATA, route.value) &&
		!Reflect.hasMetadata(ALLOW_AUTH_METHODS_KEY, route.value) &&
		!Reflect.hasMetadata(PUBLIC_ENDPOINT_KEY, route.value)
	);
}

export function AllowAuthMethods(
	methods: readonly AuthMethod[]
): ClassDecorator & MethodDecorator {
	const uniqueMethods = [...new Set(methods)];
	if (uniqueMethods.length === 0) {
		throw new TypeError('At least one authentication method must be allowed.');
	}
	return (
		target: object,
		propertyKey?: string | symbol,
		descriptor?: PropertyDescriptor
	): void => {
		if (descriptor && propertyKey !== undefined) {
			documentSecurity(uniqueMethods, target, propertyKey, descriptor);
			SetMetadata(ALLOW_AUTH_METHODS_KEY, uniqueMethods)(
				target,
				propertyKey,
				descriptor
			);
			return;
		}
		if (typeof target !== 'function') return;
		for (const key of Object.getOwnPropertyNames(target.prototype)) {
			const route = Object.getOwnPropertyDescriptor(target.prototype, key);
			if (route && inheritsClassMethods(route)) {
				documentSecurity(uniqueMethods, target.prototype, key, route);
			}
		}
		Reflect.defineMetadata(ALLOW_AUTH_METHODS_KEY, uniqueMethods, target);
	};
}
