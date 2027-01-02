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

package pod

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"golang.org/x/sys/unix"
)

const (
	terminalMultiplexerPath = "/dev/ptmx"
	terminalDirectory       = "/dev/pts"
)

type containerStreams struct {
	stdin    io.Reader
	stdout   io.Writer
	stderr   io.Writer
	terminal bool

	output  io.Writer
	child   *os.File
	held    *os.File
	drained chan struct{}
}

func openContainerStreams(terminal, stdinOpen bool, stdout, stderr io.Writer) (*containerStreams, error) {
	if terminal {
		return openTerminalStreams(stdout)
	}
	streams := &containerStreams{stdout: stdout, stderr: stderr}
	if !stdinOpen {
		return streams, nil
	}
	reader, writer, err := os.Pipe()
	if err != nil {
		return nil, fmt.Errorf("open the container input: %w", err)
	}
	streams.stdin, streams.child, streams.held = reader, reader, writer
	return streams, nil
}

func openTerminalStreams(output io.Writer) (*containerStreams, error) {
	controller, err := os.OpenFile(terminalMultiplexerPath, os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		return nil, fmt.Errorf("open a container terminal: %w", err)
	}
	terminal, err := openTerminalPeer(controller)
	if err != nil {
		return nil, errors.Join(err, controller.Close())
	}
	return &containerStreams{
		stdin: terminal, stdout: terminal, stderr: terminal, terminal: true,
		output: output, child: terminal, held: controller, drained: make(chan struct{}),
	}, nil
}

func openTerminalPeer(controller *os.File) (*os.File, error) {
	connection, err := controller.SyscallConn()
	if err != nil {
		return nil, fmt.Errorf("access the container terminal: %w", err)
	}
	var number int
	var ioctlErr error
	if err := connection.Control(func(descriptor uintptr) {
		if ioctlErr = unix.IoctlSetPointerInt(int(descriptor), unix.TIOCSPTLCK, 0); ioctlErr == nil {
			number, ioctlErr = unix.IoctlGetInt(int(descriptor), unix.TIOCGPTN)
		}
	}); err != nil {
		return nil, fmt.Errorf("access the container terminal: %w", err)
	}
	if ioctlErr != nil {
		return nil, fmt.Errorf("unlock the container terminal: %w", ioctlErr)
	}
	terminal, err := os.OpenFile(filepath.Join(terminalDirectory, strconv.Itoa(number)), os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		return nil, fmt.Errorf("open the container side of the terminal: %w", err)
	}
	return terminal, nil
}

func (streams *containerStreams) started() error {
	if streams.terminal {
		go streams.copyTerminal()
	}
	return closeOpened(streams.child)
}

func (streams *containerStreams) copyTerminal() {
	defer close(streams.drained)
	if _, err := io.Copy(streams.output, streams.held); err != nil && !errors.Is(err, syscall.EIO) && !errors.Is(err, os.ErrClosed) {
		logging.Log("read the output of a container terminal: %v", err)
	}
}

func (streams *containerStreams) ended() {
	if streams.terminal {
		timer := time.NewTimer(logging.WorkloadOutputDrainDelay)
		defer timer.Stop()
		select {
		case <-streams.drained:
		case <-timer.C:
		}
	}
	if err := closeOpened(streams.held); err != nil {
		logging.Log("close the input of an ended container: %v", err)
	}
}

func (streams *containerStreams) discard() error {
	return closeOpened(streams.child, streams.held)
}

func closeOpened(files ...*os.File) error {
	var closeErr error
	for _, file := range files {
		if file != nil {
			closeErr = errors.Join(closeErr, file.Close())
		}
	}
	return closeErr
}
