/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { quotedShellWord } from '../../common/utils/shell-word.util';
import type { ContainerMount } from '../../machine/dto/contract/workload-pod.dto';
import type { ServiceLaunch } from '../../service/types/service-runtime.types';
import { ContainerMountKind } from '../../workload/enums/container-mount-kind.enum';
import {
	DATABASE_IMAGE_ENTRYPOINT,
	DATABASE_PRIVATE_DIRECTORY,
} from '../constants/database-launch.constants';
import { DATABASE_TLS_PATHS } from '../constants/database-tls.constants';
import type { DatabaseTlsFiles } from '../types/database-engine.types';

export interface DatabaseOwnedFile {
	path: string;
	write: string;
}

export function shellLines(lines: readonly string[]): string {
	return `printf '%s\\n' ${lines.map(quotedShellWord).join(' ')}`;
}

export const SERVER_KEY_FILE: DatabaseOwnedFile = {
	path: DATABASE_TLS_PATHS.KEY,
	write: `cat ${DATABASE_TLS_PATHS.MOUNTED_KEY}`,
};

export function databaseLaunch(
	owner: string,
	server: string,
	files: readonly DatabaseOwnedFile[]
): ServiceLaunch {
	return {
		setup: [
			'set -e',
			'umask 077',
			`install -d -o ${owner} -g ${owner} -m 0700 ${DATABASE_PRIVATE_DIRECTORY}`,
			...files.flatMap(({ path, write }) => [
				`${write} > ${path}`,
				`chown ${owner}:${owner} ${path}`,
			]),
			'umask 022',
			'set +e',
			`case "$1" in ${server}) set -- ${DATABASE_IMAGE_ENTRYPOINT} "$@" ;; esac`,
		].join('\n'),
		program: [DATABASE_IMAGE_ENTRYPOINT, server],
	};
}

export function databaseTlsMounts({
	certificate,
	key,
	certificateAuthority,
}: DatabaseTlsFiles): ContainerMount[] {
	const file = (target: string, content: string): ContainerMount => ({
		kind: ContainerMountKind.FILE,
		target,
		content,
		readOnly: true,
	});
	return [
		file(DATABASE_TLS_PATHS.CERTIFICATE, certificate),
		file(DATABASE_TLS_PATHS.MOUNTED_KEY, key),
		file(DATABASE_TLS_PATHS.CERTIFICATE_AUTHORITY, certificateAuthority),
	];
}
