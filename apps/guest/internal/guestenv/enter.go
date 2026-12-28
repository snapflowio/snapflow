// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package guestenv

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"

	"golang.org/x/sys/unix"
)

const (
	containerNamespaces = unix.CLONE_NEWNS | unix.CLONE_NEWPID | unix.CLONE_NEWIPC |
		unix.CLONE_NEWUTS | unix.CLONE_NEWCGROUP | unix.CLONE_NEWNET
	procRootLink        = "root"
	procCgroupFile      = "cgroup"
	unifiedCgroupPrefix = "0::"
	currentDirectory    = "."
)

type containerTarget struct {
	pidfd  int
	root   int
	cgroup *os.File
}

type enteredOutcome struct {
	err       error
	recovered any
}

func Enter(run func() error) error {
	return OnlyContainer.Enter(run)
}

func (c Container) Enter(run func() error) error {
	return c.enter(func(*containerTarget) error { return run() })
}

func (c Container) EnterWorkDir(run func() error) error {
	user, err := c.DefaultUser()
	if err != nil {
		return err
	}
	dir := WorkDir(user)
	return c.Enter(func() error {
		if err := unix.Chdir(dir); err != nil {
			return fmt.Errorf("enter the working directory %s: %w", dir, err)
		}
		return run()
	})
}

func (c Container) enter(run func(*containerTarget) error) error {
	process, err := c.process()
	if err != nil {
		return err
	}
	outcome := make(chan enteredOutcome, 1)
	go func() {
		runtime.LockOSThread()
		defer func() {
			if recovered := recover(); recovered != nil {
				outcome <- enteredOutcome{recovered: recovered}
			}
		}()
		outcome <- enteredOutcome{err: runInContainer(process.PID, run)}
	}()
	result := <-outcome
	if result.recovered != nil {
		panic(result.recovered)
	}
	return result.err
}

func runInContainer(pid int, run func(*containerTarget) error) (err error) {
	resources, err := guestBase()
	if err != nil {
		return err
	}
	target, err := openContainer(resources, pid)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, target.close()) }()
	if err = target.join(); err != nil {
		return err
	}
	return run(target)
}

func openContainer(resources *baseResources, pid int) (*containerTarget, error) {
	pidfd, err := unix.PidfdOpen(pid, 0)
	if err != nil {
		return nil, containerProcessError(pid, err)
	}
	root, err := unix.Openat(resources.proc, procPath(pid, procRootLink), baseDirectoryFlags, 0)
	if err != nil {
		return nil, errors.Join(containerProcessError(pid, err), unix.Close(pidfd))
	}
	cgroup, err := openContainerCgroup(resources, pid)
	if err != nil {
		return nil, errors.Join(err, unix.Close(root), unix.Close(pidfd))
	}
	return &containerTarget{pidfd: pidfd, root: root, cgroup: cgroup}, nil
}

func openContainerCgroup(resources *baseResources, pid int) (*os.File, error) {
	membership, err := readAt(resources.proc, procPath(pid, procCgroupFile))
	if err != nil {
		return nil, containerProcessError(pid, err)
	}
	relative, found := unifiedCgroup(string(membership))
	if !found {
		return nil, fmt.Errorf("container process %d is in no cgroup v2 group", pid)
	}
	descriptor, err := unix.Openat(resources.cgroup, relative, cgroupDirectoryFlags, 0)
	if err != nil {
		return nil, fmt.Errorf("open the cgroup of container process %d: %w", pid, err)
	}
	return os.NewFile(uintptr(descriptor), relative), nil
}

func unifiedCgroup(membership string) (string, bool) {
	for line := range strings.Lines(membership) {
		if group, found := strings.CutPrefix(strings.TrimSpace(line), unifiedCgroupPrefix); found {
			return filepath.Join(currentDirectory, group), true
		}
	}
	return "", false
}

func containerProcessError(pid int, err error) error {
	if errors.Is(err, unix.ESRCH) || errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("%w: process %d exited", ErrContainerNotRunning, pid)
	}
	return fmt.Errorf("open container process %d: %w", pid, err)
}

func procPath(pid int, name string) string {
	return path.Join(strconv.Itoa(pid), name)
}

func (t *containerTarget) join() error {
	if err := unix.Unshare(unix.CLONE_FS); err != nil {
		return fmt.Errorf("give the thread its own filesystem context: %w", err)
	}
	if err := unix.Setns(t.pidfd, containerNamespaces); err != nil {
		return fmt.Errorf("join the container namespaces: %w", err)
	}
	if err := unix.Fchdir(t.root); err != nil {
		return fmt.Errorf("enter the container root: %w", err)
	}
	if err := unix.Chroot(currentDirectory); err != nil {
		return fmt.Errorf("root the thread in the container: %w", err)
	}
	return nil
}

func (t *containerTarget) placeInCgroup(cmd *exec.Cmd) {
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.UseCgroupFD = true
	cmd.SysProcAttr.CgroupFD = int(t.cgroup.Fd())
}

func (t *containerTarget) close() error {
	return errors.Join(unix.Close(t.pidfd), unix.Close(t.root), t.cgroup.Close())
}
