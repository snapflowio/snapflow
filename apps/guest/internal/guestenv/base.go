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
	"io"
	"os"
	"sync"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"golang.org/x/sys/unix"
)

const (
	procRoot             = "/proc"
	cgroupRoot           = "/sys/fs/cgroup"
	baseDirectoryFlags   = unix.O_PATH | unix.O_DIRECTORY | unix.O_CLOEXEC
	readOnlyFileFlags    = unix.O_RDONLY | unix.O_CLOEXEC
	writeOnlyFileFlags   = unix.O_WRONLY | unix.O_CLOEXEC
	cgroupDirectoryFlags = unix.O_RDONLY | unix.O_DIRECTORY | unix.O_CLOEXEC
)

type baseResources struct {
	proc   int
	cgroup int
	tools  *os.File
}

//nolint:gochecknoglobals // opened once in the base namespaces so threads that joined a container still reach the base procfs, cgroupfs and tools
var guestBase = sync.OnceValues(openBaseResources)

func openBaseResources() (*baseResources, error) {
	proc, err := unix.Open(procRoot, baseDirectoryFlags, 0)
	if err != nil {
		return nil, fmt.Errorf("open the guest procfs: %w", err)
	}
	cgroup, err := unix.Open(cgroupRoot, baseDirectoryFlags, 0)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("open the guest cgroupfs: %w", err), unix.Close(proc))
	}
	tools, err := os.Open(guestspec.ToolsPath)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("open the guest tools: %w", err), unix.Close(cgroup), unix.Close(proc))
	}
	return &baseResources{proc: proc, cgroup: cgroup, tools: tools}, nil
}

func readAt(directory int, name string) ([]byte, error) {
	descriptor, err := unix.Openat(directory, name, readOnlyFileFlags, 0)
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", name, err)
	}
	file := os.NewFile(uintptr(descriptor), name)
	content, readErr := io.ReadAll(file)
	if err := errors.Join(readErr, file.Close()); err != nil {
		return nil, fmt.Errorf("read %s: %w", name, err)
	}
	return content, nil
}

func writeAt(directory int, name, content string) error {
	descriptor, err := unix.Openat(directory, name, writeOnlyFileFlags, 0)
	if err != nil {
		return fmt.Errorf("open %s: %w", name, err)
	}
	file := os.NewFile(uintptr(descriptor), name)
	_, writeErr := file.WriteString(content)
	if err := errors.Join(writeErr, file.Close()); err != nil {
		return fmt.Errorf("write %s: %w", name, err)
	}
	return nil
}
