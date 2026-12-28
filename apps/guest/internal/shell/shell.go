// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"os"
	"slices"
	"strings"

	"github.com/snapflowio/guest/internal/guestenv"
)

const (
	shellsFile       = "/etc/shells"
	shellEnvironment = "SHELL"
	fallbackShell    = "sh"
)

func interactiveShells() []string {
	return []string{"/usr/bin/zsh", "/bin/zsh", "/usr/bin/bash", "/bin/bash"}
}

func scriptShells() []string {
	return []string{"/usr/bin/bash", "/bin/bash"}
}

func Interactive(container guestenv.Container) string {
	if shell, found := installedShell(container, interactiveShells()); found {
		return shell
	}
	if shell, set := os.LookupEnv(shellEnvironment); set {
		return shell
	}
	return fallbackShell
}

func scriptShell() string {
	if shell, found := installedShell(guestenv.OnlyContainer, scriptShells()); found {
		return shell
	}
	return fallbackShell
}

func installedShell(container guestenv.Container, candidates []string) (string, bool) {
	var content []byte
	if err := container.Enter(func() error {
		listed, err := os.ReadFile(shellsFile)
		content = listed
		return err
	}); err != nil {
		return "", false
	}
	installed := strings.Fields(string(content))
	for _, shell := range candidates {
		if slices.Contains(installed, shell) {
			return shell, true
		}
	}
	return "", false
}

func Login(user guestenv.User) string {
	if loginShell, usable := user.UsableShell(); usable {
		return loginShell
	}
	return Interactive(user.Container)
}
