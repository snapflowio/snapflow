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

package process

import (
	"fmt"
	"os"
	"sort"
	"strings"

	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const (
	HomeVariable     = "HOME"
	HostnameVariable = "HOSTNAME"
	pathVariable     = "PATH"
	terminalType     = "TERM"
	RootHome         = "/root"
	defaultPath      = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
	defaultTerminal  = "xterm"
)

func BuildWorkloadEnv(container guestconfig.ContainerConfig, secretEnv map[string]string) []string {
	env := map[string]string{
		pathVariable:           defaultPath,
		"SNAPFLOW_PROJECT_DIR": container.Workdir,
	}
	if container.TTY {
		env[terminalType] = defaultTerminal
	}
	for key, value := range container.Env {
		if !ValidEnvironmentKey(key) {
			continue
		}
		env[key] = value
	}
	for key, value := range container.ResolveSecretEnv(secretEnv) {
		env[key] = value
	}

	return EnvironmentEntries(env)
}

func BuildGuestEnv(runtimeEnv map[string]string) []string {
	env := map[string]string{
		HomeVariable: RootHome,
		pathVariable: defaultPath,
	}
	for key, value := range runtimeEnv {
		if !ValidEnvironmentKey(key) {
			continue
		}
		env[key] = value
	}
	return EnvironmentEntries(env)
}

func EnvironmentEntries(env map[string]string) []string {
	keys := make([]string, 0, len(env))
	for key := range env {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	entries := make([]string, 0, len(keys))
	for _, key := range keys {
		entries = append(entries, fmt.Sprintf("%s=%s", key, env[key]))
	}
	return entries
}

func CommandArgs(container guestconfig.ContainerConfig, secretEnv map[string]string) []string {
	args := container.ResolveArgs(secretEnv)
	for len(args) > 0 && args[0] == "" {
		args = args[1:]
	}
	return args
}

func SetProcessEnv(env []string) error {
	os.Clearenv()
	for _, value := range env {
		if name, setting, found := strings.Cut(value, "="); found {
			if err := os.Setenv(name, setting); err != nil {
				return fmt.Errorf("set process environment variable %q: %w", name, err)
			}
		}
	}
	return nil
}

func ValidEnvironmentKey(key string) bool {
	return strings.TrimSpace(key) != "" && !strings.Contains(key, "=")
}
