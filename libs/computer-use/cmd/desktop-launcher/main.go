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
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/common-go/pkg/guestspec"
)

const (
	desktopExtensionRoot               = guestspec.DesktopMountPath
	desktopStateRoot                   = "/run/snapflow/desktop"
	desktopWorkspace                   = "/workspace"
	desktopHome                        = "/home/snapflow"
	desktopRuntimeRoot                 = "/run/snapflow"
	desktopTemporaryRoot               = "/tmp"
	desktopExecutablePath              = "/components/snapflow-desktop"
	desktopPluginPath                  = "/components/snapflow-computer-use"
	desktopProjectDirectoryEnvironment = "SNAPFLOW_DESKTOP_PROJECT_DIR"
	defaultDesktopUser                 = "root"
	terminalExecutable                 = "xfce4-terminal"
	workloadShellMode                  = "workload-shell"
	modeArgument                       = 1
	exitFailure                        = 1
	environmentAssignment              = "="
	desktopStateMode                   = 0o700
	filesystemRoot                     = "/"
)

func main() {
	if err := run(os.Args); err != nil {
		fmt.Fprintf(os.Stderr, "desktop launcher: %v\n", err)
		os.Exit(exitFailure)
	}
}

func run(arguments []string) error {
	if filepath.Base(arguments[0]) == terminalExecutable {
		return runTerminalClient()
	}
	if len(arguments) <= modeArgument {
		return runDesktopDriver()
	}
	switch mode := arguments[modeArgument]; mode {
	case workloadShellMode:
		return runWorkloadShell()
	case guestspec.ComputerUseSelfCheckArgument:
		return runPluginSelfCheck()
	default:
		return fmt.Errorf("unknown desktop launcher mode %q", mode)
	}
}

func runPluginSelfCheck() error {
	mounts := append(desktopSystemMounts(), desktopMount{source: desktopTemporaryRoot, target: desktopTemporaryRoot, recursive: true})
	if err := enterDesktopRoot("", mounts); err != nil {
		return err
	}
	return syscall.Exec(
		desktopPluginPath,
		[]string{desktopPluginPath, guestspec.ComputerUseSelfCheckArgument},
		platformEnvironment(),
	)
}

func platformEnvironment() []string {
	environment := sanitizePlatformEnvironment(os.Environ())
	return setEnvironment(environment, "PATH", platformExecutablePath)
}

func runDesktopDriver() error {
	projectDir, err := absoluteEnvironmentPath(desktopProjectDirectoryEnvironment)
	if err != nil {
		return err
	}
	workloadRoot, err := absoluteEnvironmentPath(guestspec.DesktopWorkloadRootEnvironment)
	if err != nil {
		return err
	}
	if err := requireDirectory(desktopExtensionRoot); err != nil {
		return fmt.Errorf("inspect desktop extension: %w", err)
	}
	homeSource := filepath.Join(desktopStateRoot, "home")
	if err := os.MkdirAll(homeSource, desktopStateMode); err != nil {
		return fmt.Errorf("create desktop state directory: %w", err)
	}
	mounts := append([]desktopMount{
		{source: filesystemRoot, target: guestspec.DesktopGuestRoot, recursive: true},
		{source: desktopStateRoot, target: desktopRuntimeRoot},
		{source: homeSource, target: desktopHome},
		{source: filesystemRoot, target: guestspec.DesktopWorkloadRoot, recursive: true, workload: true},
		{source: projectDir, target: desktopWorkspace, recursive: true, workload: true},
		{source: desktopTemporaryRoot, target: desktopTemporaryRoot, recursive: true, workload: true},
	}, desktopSystemMounts()...)
	if err := enterDesktopRoot(workloadRoot, mounts); err != nil {
		return err
	}
	if err := os.Chdir(desktopWorkspace); err != nil {
		return fmt.Errorf("enter desktop workspace: %w", err)
	}
	environment := platformEnvironment()
	environment = setEnvironment(environment, "HOME", desktopHome)
	environment = setEnvironment(environment, "PWD", desktopWorkspace)
	environment = setEnvironment(
		environment,
		guestspec.SandboxUserEnvironment,
		deployment.EnvironmentOr(guestspec.SandboxUserEnvironment, defaultDesktopUser),
	)
	return syscall.Exec(desktopPluginPath, []string{desktopPluginPath}, environment)
}

func absoluteEnvironmentPath(name string) (string, error) {
	path := filepath.Clean(strings.TrimSpace(os.Getenv(name)))
	if !filepath.IsAbs(path) {
		return "", fmt.Errorf("%s must be an absolute path", name)
	}
	return path, nil
}

func requireDirectory(path string) error {
	info, err := os.Stat(path)
	if err != nil {
		return err
	}
	if !info.IsDir() {
		return fmt.Errorf("%s is not a directory", path)
	}
	return nil
}

func setEnvironment(environment []string, name, value string) []string {
	prefix := name + environmentAssignment
	for index, entry := range environment {
		if strings.HasPrefix(entry, prefix) {
			environment[index] = prefix + value
			return environment
		}
	}
	return append(environment, prefix+value)
}

func sanitizePlatformEnvironment(environment []string) []string {
	unsafeNames := map[string]struct{}{
		"GCONV_PATH": {}, "GTK_PATH": {}, "LD_LIBRARY_PATH": {},
		"LD_PRELOAD": {}, "PYTHONPATH": {},
	}
	return filterEnvironment(environment, func(name string) bool {
		_, unsafe := unsafeNames[name]
		return unsafe
	})
}

func filterEnvironment(environment []string, drop func(name string) bool) []string {
	result := make([]string, 0, len(environment))
	for _, entry := range environment {
		if name, _, found := strings.Cut(entry, environmentAssignment); found && drop(name) {
			continue
		}
		result = append(result, entry)
	}
	return result
}
