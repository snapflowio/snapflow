// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package session

import (
	"errors"
	"fmt"
	"os"
	"strings"
	"syscall"
	"time"

	common_errors "github.com/snapflowio/common-go/pkg/errors"
)

const (
	inputPipeMode           = 0o600
	lineEnding              = "\n"
	inputReaderWaitTimeout  = 2 * time.Second
	inputReaderPollInterval = 10 * time.Millisecond
)

func (s *Service) SendInput(sessionID, commandID, data string) error {
	_, target, err := s.lookupCommand(sessionID, commandID)
	if err != nil {
		return err
	}
	if exitCode := target.recordedExitCode(); exitCode != nil {
		return common_errors.NewGoneError(fmt.Errorf("command has already completed with exit code %d", *exitCode))
	}
	if !strings.HasSuffix(data, lineEnding) {
		data += lineEnding
	}
	if err := writeInput(target, data); err != nil {
		if errors.Is(err, syscall.ENXIO) || errors.Is(err, os.ErrNotExist) {
			return common_errors.NewGoneError(errors.New("command is no longer reading input"))
		}
		return common_errors.NewInternalServerError(fmt.Errorf("write to input pipe: %w", err))
	}
	if !target.suppressInputEcho {
		if err := appendTo(target.outputPath(), stdoutMarker+data, 0); err != nil {
			s.logger.Debug("Failed to echo input to the command log", "error", err)
		}
	}
	return nil
}

func writeInput(target *command, data string) error {
	deadline := time.Now().Add(inputReaderWaitTimeout)
	for {
		err := appendTo(target.inputPath(), data, syscall.O_NONBLOCK)
		if !errors.Is(err, syscall.ENXIO) || !time.Now().Before(deadline) {
			return err
		}
		_, exited, readErr := readExitCode(target.exitCodePath())
		if readErr != nil {
			return errors.Join(err, readErr)
		}
		if exited {
			return err
		}
		time.Sleep(inputReaderPollInterval)
	}
}

func appendTo(path, data string, extraFlags int) error {
	file, err := os.OpenFile(path, os.O_APPEND|os.O_WRONLY|extraFlags, inputPipeMode)
	if err != nil {
		return err
	}
	_, writeErr := file.WriteString(data)
	return errors.Join(writeErr, file.Close())
}
