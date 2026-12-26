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
	"os"
	"os/exec"
	"strings"
)

const (
	fallbackShellName        = "sh"
	fallbackShellTool        = "/busybox"
	pathSeparator            = "/"
	firstExtraFileDescriptor = 3
	descriptorPathFormat     = "/proc/self/fd/%d"
)

var ErrWorkingFolderMissing = errors.New("the working folder does not exist")

func Start(cmd *exec.Cmd) error {
	return OnlyContainer.start(cmd, cmd.Start)
}

func LookPath(name string) (string, error) {
	var found string
	err := Enter(func() error {
		resolved, err := exec.LookPath(name)
		found = resolved
		return err
	})
	return found, err
}

func CheckDir(dir string) error {
	return Enter(func() error { return checkWorkingFolder(dir) })
}

func (c Container) start(cmd *exec.Cmd, start func() error) error {
	if err := c.enter(func(target *containerTarget) error {
		if err := checkWorkingFolder(cmd.Dir); err != nil {
			return err
		}
		if err := resolveCommand(cmd); err != nil {
			return err
		}
		target.placeInCgroup(cmd)
		return start()
	}); err != nil {
		return err
	}
	ReleaseOOMProtection(cmd.Process.Pid)
	return nil
}

func checkWorkingFolder(dir string) error {
	if dir == "" {
		return nil
	}
	info, err := os.Stat(dir)
	if errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("%w: %s", ErrWorkingFolderMissing, dir)
	}
	if err != nil {
		return fmt.Errorf("check the working folder %s: %w", dir, err)
	}
	if !info.IsDir() {
		return fmt.Errorf("%w: %s is not a folder", ErrWorkingFolderMissing, dir)
	}
	return nil
}

func resolveCommand(cmd *exec.Cmd) error {
	name := cmd.Args[0]
	if strings.Contains(name, pathSeparator) {
		return nil
	}
	resolved, err := exec.LookPath(name)
	switch {
	case err == nil:
		cmd.Path = resolved
	case name == fallbackShellName:
		if err := useFallbackShell(cmd); err != nil {
			return err
		}
	default:
		return fmt.Errorf("find %s in the sandbox container: %w", name, err)
	}
	cmd.Err = nil
	return nil
}

func useFallbackShell(cmd *exec.Cmd) error {
	tools, err := AttachTools(cmd)
	if err != nil {
		return err
	}
	cmd.Path = tools + fallbackShellTool
	return nil
}

func AttachTools(cmd *exec.Cmd) (string, error) {
	resources, err := guestBase()
	if err != nil {
		return "", err
	}
	cmd.ExtraFiles = append(cmd.ExtraFiles, resources.tools)
	return fmt.Sprintf(descriptorPathFormat, firstExtraFileDescriptor+len(cmd.ExtraFiles)-1), nil
}
