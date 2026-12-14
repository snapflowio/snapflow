// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/moby/sys/user"
	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/common-go/pkg/guestspec"
	"golang.org/x/sys/unix"
)

const (
	userDatabasePath        = "/etc/passwd"
	groupPath               = "/etc/group"
	rootHome                = "/root"
	userSpecSeparator       = ":"
	pluginEnvironmentPrefix = "PLUGIN_"
	magicCookieMarker       = "MAGIC_COOKIE"
	executableBits          = 0o111
)

func candidateShells() []string {
	return []string{"/bin/bash", "/bin/sh"}
}

type workloadAccount struct {
	name  string
	shell string
}

func runWorkloadShell() error {
	projectDirectory := filepath.Clean(strings.TrimSpace(os.Getenv(desktopProjectDirectoryEnvironment)))
	if !filepath.IsAbs(projectDirectory) {
		return errors.New("workload project directory must be absolute")
	}
	projectOnHost := filepath.Join(guestspec.DesktopSandboxRoot, strings.TrimPrefix(projectDirectory, "/"))
	if err := requireDirectory(projectOnHost); err != nil {
		return fmt.Errorf("inspect workload project directory: %w", err)
	}
	userSpec := deployment.EnvironmentOr(guestspec.SandboxUserEnvironment, defaultDesktopUser)
	sandboxPasswd := filepath.Join(guestspec.DesktopSandboxRoot, userDatabasePath)
	identity, err := user.GetExecUserPath(
		userSpec,
		&user.ExecUser{Uid: 0, Gid: 0, Home: rootHome},
		sandboxPasswd,
		filepath.Join(guestspec.DesktopSandboxRoot, groupPath),
	)
	if err != nil {
		return fmt.Errorf("resolve workload user %q: %w", userSpec, err)
	}
	account, err := lookupWorkloadAccount(sandboxPasswd, userSpec, identity.Uid)
	if err != nil {
		return err
	}
	if err := unix.Chroot(guestspec.DesktopSandboxRoot); err != nil {
		return fmt.Errorf("enter workload root: %w", err)
	}
	if err := os.Chdir(projectDirectory); err != nil {
		return fmt.Errorf("enter workload project directory: %w", err)
	}
	shell, err := resolveWorkloadShell(account.shell)
	if err != nil {
		return err
	}
	if err := unix.Setgroups(append([]int{identity.Gid}, identity.Sgids...)); err != nil {
		return fmt.Errorf("set workload supplementary groups: %w", err)
	}
	if err := unix.Setgid(identity.Gid); err != nil {
		return fmt.Errorf("set workload group: %w", err)
	}
	if err := unix.Setuid(identity.Uid); err != nil {
		return fmt.Errorf("set workload user: %w", err)
	}

	environment := sanitizeWorkloadEnvironment(os.Environ())
	environment = setEnvironment(environment, "HOME", identity.Home)
	environment = setEnvironment(environment, "USER", account.name)
	environment = setEnvironment(environment, "LOGNAME", account.name)
	environment = setEnvironment(environment, "SHELL", shell)
	environment = setEnvironment(environment, "PWD", projectDirectory)
	return syscall.Exec(shell, []string{shell, "-l"}, environment)
}

func sanitizeWorkloadEnvironment(environment []string) []string {
	return filterEnvironment(environment, func(name string) bool {
		return strings.HasPrefix(name, pluginEnvironmentPrefix) || strings.Contains(name, magicCookieMarker)
	})
}

func lookupWorkloadAccount(usersPath, userSpec string, uid int) (workloadAccount, error) {
	name, _, _ := strings.Cut(userSpec, userSpecSeparator)
	entries, err := user.ParsePasswdFileFilter(usersPath, func(entry user.User) bool {
		return entry.Uid == uid
	})
	if errors.Is(err, os.ErrNotExist) {
		return workloadAccount{name: name}, nil
	}
	if err != nil {
		return workloadAccount{}, fmt.Errorf("read workload user database: %w", err)
	}
	if len(entries) == 0 {
		return workloadAccount{name: name}, nil
	}
	return workloadAccount{name: entries[0].Name, shell: entries[0].Shell}, nil
}

func resolveWorkloadShell(configured string) (string, error) {
	candidates := candidateShells()
	if filepath.IsAbs(configured) {
		candidates = append([]string{configured}, candidates...)
	}
	for _, candidate := range candidates {
		info, err := os.Stat(candidate)
		if err == nil && info.Mode().IsRegular() && info.Mode().Perm()&executableBits != 0 {
			return candidate, nil
		}
	}
	return "", errors.New("workload image does not contain an executable login shell")
}
