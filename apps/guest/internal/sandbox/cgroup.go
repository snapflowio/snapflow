// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"errors"
	"io/fs"
	"log/slog"
	"os"
	"os/exec"
	"sync"
	"syscall"

	"github.com/snapflowio/microvm-go/guest"
)

var userSessionCgroup = sync.OnceValue(openUserSessionCgroup) //nolint:gochecknoglobals // clone3 needs the cgroup directory open at every start, so one descriptor serves every user session in the process

func openUserSessionCgroup() *os.File {
	directory, err := os.Open(guest.UserSessionCgroupPath)
	if err != nil {
		if !errors.Is(err, fs.ErrNotExist) {
			slog.Warn("User sessions stay outside the user session cgroup", "path", guest.UserSessionCgroupPath, "error", err)
		}
		return nil
	}
	return directory
}

func placeInUserSessionCgroup(cmd *exec.Cmd) {
	directory := userSessionCgroup()
	if directory == nil {
		return
	}
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.UseCgroupFD = true
	cmd.SysProcAttr.CgroupFD = int(directory.Fd())
}
