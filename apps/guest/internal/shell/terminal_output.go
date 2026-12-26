// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"errors"
	"log/slog"
	"os"
	"syscall"
	"time"
)

const (
	terminalReadBufferSize = 32 << 10
	terminalQuietPeriod    = time.Second
)

type TerminalOutput struct {
	terminal *os.File
	logger   *slog.Logger
	exited   chan struct{}
	ended    chan struct{}
}

func NewTerminalOutput(terminal *os.File, emit func([]byte), logger *slog.Logger) *TerminalOutput {
	output := &TerminalOutput{terminal: terminal, logger: logger, exited: make(chan struct{}), ended: make(chan struct{})}
	go output.copy(emit)
	return output
}

func (o *TerminalOutput) copy(emit func([]byte)) {
	defer close(o.ended)
	buffer := make([]byte, terminalReadBufferSize)
	for {
		read, err := o.terminal.Read(buffer)
		if read > 0 {
			emit(append([]byte(nil), buffer[:read]...))
		}
		if err != nil {
			if !errors.Is(err, syscall.EIO) && !errors.Is(err, os.ErrDeadlineExceeded) {
				o.logger.Debug("Terminal output ended", "error", err)
			}
			return
		}
		select {
		case <-o.exited:
			o.expectEnd()
		default:
		}
	}
}

func (o *TerminalOutput) expectEnd() {
	if err := o.terminal.SetReadDeadline(time.Now().Add(terminalQuietPeriod)); err != nil {
		o.logger.Debug("Failed to bound the remaining terminal output", "error", err)
	}
}

func (o *TerminalOutput) Finish() {
	o.expectEnd()
	close(o.exited)
	abandoned := time.NewTimer(PipeDrainTimeout)
	defer abandoned.Stop()
	select {
	case <-o.ended:
	case <-abandoned.C:
		o.logger.Debug("Stopped reading a terminal that a background process keeps writing to")
	}
}
