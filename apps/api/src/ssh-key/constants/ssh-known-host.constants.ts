/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DEFAULT_SSH_PORT = 22;

const HTTPS_SSH_PORT = 443;

const GITHUB_HOST_KEY =
	'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl';
const GITLAB_HOST_KEY =
	'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAfuCHKVTjquxvt6CM6tdG4SLp1Btn/nOeHHE5UOzRdf';
const BITBUCKET_HOST_KEY =
	'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIazEu89wgQZ4bqs3d63QSMzYVa0MuJ2e2gKTKqu+UUO';

interface PublishedHostKey {
	host: string;
	port: number;
	publicKey: string;
}

export const PUBLISHED_HOST_KEYS: readonly PublishedHostKey[] = [
	{ host: 'github.com', port: DEFAULT_SSH_PORT, publicKey: GITHUB_HOST_KEY },
	{ host: 'ssh.github.com', port: HTTPS_SSH_PORT, publicKey: GITHUB_HOST_KEY },
	{ host: 'gitlab.com', port: DEFAULT_SSH_PORT, publicKey: GITLAB_HOST_KEY },
	{
		host: 'altssh.gitlab.com',
		port: HTTPS_SSH_PORT,
		publicKey: GITLAB_HOST_KEY,
	},
	{
		host: 'bitbucket.org',
		port: DEFAULT_SSH_PORT,
		publicKey: BITBUCKET_HOST_KEY,
	},
	{
		host: 'altssh.bitbucket.org',
		port: HTTPS_SSH_PORT,
		publicKey: BITBUCKET_HOST_KEY,
	},
];
