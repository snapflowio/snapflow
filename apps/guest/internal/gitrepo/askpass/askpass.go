// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package askpass

import "strings"

const (
	UsernameVariable = "SNAPFLOW_GIT_USERNAME"
	PasswordVariable = "SNAPFLOW_GIT_PASSWORD"
	usernamePrompt   = "Username"
)

func Variable(prompt string) string {
	if strings.HasPrefix(prompt, usernamePrompt) {
		return UsernameVariable
	}
	return PasswordVariable
}
