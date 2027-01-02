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

package launcher

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"unsafe"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"golang.org/x/sys/unix"
)

const nullDevicePath = "/dev/null"

type Security struct {
	Capabilities []int `json:"capabilities"`
	Privileged   bool  `json:"privileged"`
	Seccomp      bool  `json:"seccomp"`
}

type ProcessLaunch struct {
	Args       []string             `json:"args"`
	Env        []string             `json:"env"`
	Workdir    string               `json:"workdir"`
	User       string               `json:"user"`
	Security   Security             `json:"security"`
	Terminal   bool                 `json:"terminal,omitempty"`
	NewVolumes []string             `json:"newVolumes,omitempty"`
	Platform   guestconfig.Platform `json:"platform"`
}

type preparedLaunch struct {
	path string
	args []string
	env  []string
}

func prepareLaunch(launch ProcessLaunch) (preparedLaunch, error) {
	if err := ensureWorkloadUser(launch.User, systemAccountFiles()); err != nil {
		return preparedLaunch{}, fmt.Errorf("provision workload user: %w", err)
	}
	identity, err := resolveWorkloadIdentity(launch.Platform, launch.User)
	if err != nil {
		return preparedLaunch{}, err
	}
	hostname, err := os.Hostname()
	if err != nil {
		return preparedLaunch{}, fmt.Errorf("read the container hostname: %w", err)
	}
	env := environmentWithDefault(environmentWithDefault(launch.Env, process.HomeVariable, identity.home), process.HostnameVariable, hostname)
	if err := process.SetProcessEnv(env); err != nil {
		return preparedLaunch{}, err
	}
	if err := os.MkdirAll(launch.Workdir, workdirMode); err != nil {
		return preparedLaunch{}, fmt.Errorf("create workdir %s: %w", launch.Workdir, err)
	}
	if err := errors.Join(giveNewVolumesToWorkload(launch.NewVolumes, identity), giveStdioToWorkload(identity), applyProcessSecurity(launch.Security, identity)); err != nil {
		return preparedLaunch{}, err
	}
	if err := unix.Chdir(launch.Workdir); err != nil {
		return preparedLaunch{}, fmt.Errorf("enter workdir %s: %w", launch.Workdir, err)
	}
	prepared := preparedLaunch{args: launch.Args, env: env}
	if len(launch.Args) == 0 {
		return prepared, nil
	}
	prepared.path, err = exec.LookPath(launch.Args[0])
	if err != nil && !errors.Is(err, exec.ErrDot) {
		return preparedLaunch{}, &launchError{code: launchFailureCode(err), err: fmt.Errorf("resolve %s: %w", launch.Args[0], err)}
	}
	if !filepath.IsAbs(prepared.path) {
		prepared.path = filepath.Join(launch.Workdir, prepared.path)
	}
	if launch.Security.Seccomp {
		if err := loadDefaultSeccompProfile(launch.Security.Capabilities); err != nil {
			return preparedLaunch{}, err
		}
	}
	return prepared, nil
}

func giveNewVolumesToWorkload(paths []string, identity workloadIdentity) error {
	for _, path := range paths {
		if err := os.Chown(path, int(identity.uid), int(identity.gid)); err != nil {
			return fmt.Errorf("give new volume %s to the workload user: %w", path, err)
		}
	}
	return nil
}

func giveStdioToWorkload(identity workloadIdentity) error {
	var null unix.Stat_t
	if err := unix.Stat(nullDevicePath, &null); err != nil && !errors.Is(err, unix.ENOENT) {
		return fmt.Errorf("inspect %s: %w", nullDevicePath, err)
	}
	for _, descriptor := range []int{unix.Stdin, unix.Stdout, unix.Stderr} {
		if err := giveStreamToWorkload(descriptor, null.Rdev, identity); err != nil {
			return err
		}
	}
	return nil
}

func giveStreamToWorkload(descriptor int, nullDevice uint64, identity workloadIdentity) error {
	var stream unix.Stat_t
	if err := unix.Fstat(descriptor, &stream); err != nil {
		return fmt.Errorf("inspect standard stream %d: %w", descriptor, err)
	}
	isNull := stream.Mode&unix.S_IFMT == unix.S_IFCHR && stream.Rdev == nullDevice
	if isNull || (stream.Uid == identity.uid && stream.Gid == identity.gid) {
		return nil
	}
	err := unix.Fchown(descriptor, int(identity.uid), int(identity.gid))
	if err == nil || errors.Is(err, unix.EINVAL) || errors.Is(err, unix.EPERM) {
		return nil
	}
	return fmt.Errorf("give standard stream %d to the workload user: %w", descriptor, err)
}

func applyProcessSecurity(security Security, identity workloadIdentity) error {
	if err := limitCapabilities(security.Capabilities); err != nil {
		return err
	}
	if !security.Privileged {
		if err := unix.Prctl(unix.PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0); err != nil {
			return fmt.Errorf("set no_new_privs: %w", err)
		}
	}
	return switchIdentity(identity)
}

func switchIdentity(identity workloadIdentity) error {
	groups := identity.groups
	if len(groups) == 0 {
		groups = []uint32{identity.gid}
	}
	if _, _, errno := unix.RawSyscall(unix.SYS_SETGROUPS, uintptr(len(groups)), uintptr(unsafe.Pointer(&groups[0])), 0); errno != 0 {
		return fmt.Errorf("set supplementary groups: %w", errno)
	}
	if _, _, errno := unix.RawSyscall(unix.SYS_SETRESGID, uintptr(identity.gid), uintptr(identity.gid), uintptr(identity.gid)); errno != 0 {
		return fmt.Errorf("switch to group %d: %w", identity.gid, errno)
	}
	if _, _, errno := unix.RawSyscall(unix.SYS_SETRESUID, uintptr(identity.uid), uintptr(identity.uid), uintptr(identity.uid)); errno != 0 {
		return fmt.Errorf("switch to user %d: %w", identity.uid, errno)
	}
	return nil
}

type launchError struct {
	code int
	err  error
}

func (e *launchError) Error() string {
	return e.err.Error()
}

func (e *launchError) Unwrap() error {
	return e.err
}

func launchFailureCode(err error) int {
	if errors.Is(err, exec.ErrNotFound) || errors.Is(err, os.ErrNotExist) {
		return process.CommandNotFoundExitCode
	}
	return process.CommandNotExecutableExitCode
}

func failLaunch(err error) {
	code := process.ContainerSetupExitCode
	var failure *launchError
	if errors.As(err, &failure) {
		code = failure.code
	}
	logging.Log("container start failed: %v", err)
	os.Exit(code)
}
