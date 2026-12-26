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

	"github.com/creack/pty"
	"golang.org/x/sys/unix"
)

func StartPTY(cmd *exec.Cmd, size *pty.Winsize) (*os.File, error) {
	return OnlyContainer.StartPTY(cmd, size)
}

func (c Container) StartPTY(cmd *exec.Cmd, size *pty.Winsize) (*os.File, error) {
	var terminal *os.File
	err := c.start(cmd, func() error {
		started, err := pty.StartWithSize(cmd, size)
		terminal = started
		return err
	})
	if err != nil {
		return nil, err
	}
	interruptible, err := interruptibleTerminal(terminal)
	if err != nil {
		return nil, errors.Join(err, cmd.Process.Kill(), cmd.Wait())
	}
	return interruptible, nil
}

func ResizePTY(terminal *os.File, rows, cols uint16) error {
	connection, err := terminal.SyscallConn()
	if err != nil {
		return fmt.Errorf("access the terminal: %w", err)
	}
	var resizeErr error
	if err := connection.Control(func(fd uintptr) {
		resizeErr = unix.IoctlSetWinsize(int(fd), unix.TIOCSWINSZ, &unix.Winsize{Row: rows, Col: cols})
	}); err != nil {
		return fmt.Errorf("access the terminal: %w", err)
	}
	return resizeErr
}

func interruptibleTerminal(blocking *os.File) (*os.File, error) {
	descriptor, err := unix.FcntlInt(blocking.Fd(), unix.F_DUPFD_CLOEXEC, 0)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("duplicate the terminal: %w", err), blocking.Close())
	}
	if err := unix.SetNonblock(descriptor, true); err != nil {
		return nil, errors.Join(fmt.Errorf("make the terminal interruptible: %w", err), unix.Close(descriptor), blocking.Close())
	}
	terminal := os.NewFile(uintptr(descriptor), blocking.Name())
	if err := blocking.Close(); err != nil {
		return nil, errors.Join(fmt.Errorf("close the blocking terminal: %w", err), terminal.Close())
	}
	return terminal, nil
}
