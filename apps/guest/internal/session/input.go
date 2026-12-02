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
	input, err := openInput(target)
	if err != nil {
		return inputError(err)
	}
	if !target.suppressInputEcho {
		if err := target.echo(data); err != nil {
			s.logger.Debug("Failed to echo input to the command log", "error", err)
		}
	}
	_, writeErr := input.WriteString(data)
	if err := errors.Join(writeErr, input.Close()); err != nil {
		return inputError(err)
	}
	return nil
}

func inputError(err error) error {
	if errors.Is(err, syscall.ENXIO) || errors.Is(err, syscall.EPIPE) || errors.Is(err, os.ErrNotExist) {
		return common_errors.NewGoneError(errors.New("command is no longer reading input"))
	}
	return common_errors.NewInternalServerError(fmt.Errorf("write to input pipe: %w", err))
}

func openInput(target *command) (*os.File, error) {
	deadline := time.Now().Add(inputReaderWaitTimeout)
	for {
		input, err := os.OpenFile(target.inputPath(), os.O_WRONLY|syscall.O_NONBLOCK, inputPipeMode)
		if !errors.Is(err, syscall.ENXIO) || !time.Now().Before(deadline) {
			return input, err
		}
		_, exited, readErr := readExitCode(target.exitCodePath())
		if readErr != nil {
			return nil, errors.Join(err, readErr)
		}
		if exited {
			return nil, err
		}
		time.Sleep(inputReaderPollInterval)
	}
}
