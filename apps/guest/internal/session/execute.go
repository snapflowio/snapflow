// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package session

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/google/uuid"
	common_errors "github.com/snapflowio/common-go/pkg/errors"
	"github.com/snapflowio/guest/internal/common"
	"github.com/snapflowio/guest/internal/sandbox"
	"github.com/snapflowio/guest/internal/util"
)

const (
	exitPollInterval = 50 * time.Millisecond
	scriptFileMode   = 0o600
	cancelledExit    = 1
	syncInputOpen    = `cat /dev/null > "$ip" & ip_pid=$!`
	syncInputClose   = `kill "$ip_pid" 2>/dev/null; wait "$ip_pid" 2>/dev/null`
)

const wrapperFormat = `
{
	ip=%s

	%s

	{ . %s; } < "$ip" > %s 2> %s
	_ec=$?

	%s

	echo "$_ec" > %s
}
`

func (s *Service) Execute(ctx context.Context, sessionID, commandID, script string, async, suppressInputEcho bool) (*Execution, error) {
	found, err := s.lookup(sessionID)
	if err != nil {
		return nil, err
	}
	if found.hasEnded() {
		return nil, common_errors.NewGoneError(errSessionEnded)
	}
	if commandID == "" {
		commandID = uuid.NewString()
	}
	if err := ValidateID(commandID); err != nil {
		return nil, err
	}
	dir, err := s.directory(sessionID, commandID)
	if err != nil {
		return nil, err
	}
	created := &command{id: commandID, text: script, suppressInputEcho: suppressInputEcho, dir: dir}
	if !found.commands.SetIfAbsent(commandID, created) {
		return nil, common_errors.NewConflictError(errors.New("command with the given ID already exists"))
	}
	output, err := startRelay(created, found.user, async, s.logger)
	if err != nil {
		found.commands.Pop(commandID)
		return nil, common_errors.NewBadRequestError(err)
	}
	if err := found.write(wrapCommand(created, async)); err != nil {
		found.commands.Pop(commandID)
		cause := errors.Join(fmt.Errorf("write command: %w", err), output.release())
		if errors.Is(err, os.ErrClosed) || errors.Is(err, syscall.EPIPE) || found.hasEnded() {
			return nil, common_errors.NewGoneError(errors.Join(errSessionEnded, cause))
		}
		return nil, common_errors.NewBadRequestError(cause)
	}
	go func() {
		output.finish(found.ended)
		if found.hasEnded() && created.recordedExitCode() == nil {
			created.recordExitCode(found.shellExitCode())
		}
		s.retain(found, created)
	}()
	if async {
		return &Execution{CommandID: commandID}, nil
	}
	return s.awaitExecution(ctx, found, created)
}

func prepareCommand(created *command, user sandbox.User) error {
	if err := user.MkdirAll(created.dir, sessionDirectoryMode); err != nil {
		return fmt.Errorf("create command directory: %w", err)
	}
	logFile, err := os.Create(created.outputPath())
	if err != nil {
		return fmt.Errorf("create command log: %w", err)
	}
	if err := logFile.Close(); err != nil {
		return fmt.Errorf("close command log: %w", err)
	}
	if err := os.WriteFile(created.scriptPath(), []byte(created.text), scriptFileMode); err != nil {
		return fmt.Errorf("write command script: %w", err)
	}
	for _, path := range []string{created.outputPath(), created.scriptPath()} {
		if err := user.Own(path); err != nil {
			return err
		}
	}
	return nil
}

func wrapCommand(created *command, async bool) string {
	inputOpen, inputClose := syncInputOpen, syncInputClose
	if async {
		inputOpen, inputClose = "", ""
	}
	return fmt.Sprintf(
		wrapperFormat,
		util.ShellQuote(created.inputPath()),
		inputOpen,
		util.ShellQuote(created.scriptPath()),
		util.ShellQuote(created.stdoutPath()),
		util.ShellQuote(created.stderrPath()),
		inputClose,
		util.ShellQuote(created.statusPath()),
	)
}

func (s *Service) awaitExecution(ctx context.Context, found *session, created *command) (*Execution, error) {
	ticker := time.NewTicker(exitPollInterval)
	defer ticker.Stop()
	for {
		exitCode, exited, err := readExitCode(created.exitCodePath())
		if err != nil {
			return nil, common_errors.NewBadRequestError(err)
		}
		if exited {
			created.recordExitCode(exitCode)
			return collectExecution(created, exitCode)
		}
		select {
		case <-found.ended:
			created.recordExitCode(found.shellExitCode())
			return nil, common_errors.NewGoneError(errSessionEnded)
		case <-ctx.Done():
			return nil, common_errors.NewRequestTimeoutError(fmt.Errorf("wait for command %s: %w", created.id, ctx.Err()))
		case <-ticker.C:
		}
	}
}

func collectExecution(created *command, exitCode int) (*Execution, error) {
	log, truncated, err := common.ReadTail(created.outputPath(), common.MaxCapturedOutputBytes)
	if err != nil {
		return nil, common_errors.NewBadRequestError(fmt.Errorf("read command log: %w", err))
	}
	output, stdout, stderr := Demux(log)
	return &Execution{
		CommandID: created.id,
		Output:    string(output),
		Stdout:    string(stdout),
		Stderr:    string(stderr),
		ExitCode:  exitCode,
		Truncated: truncated || created.truncated(),
	}, nil
}

func readExitCode(path string) (int, bool, error) {
	content, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, fmt.Errorf("read exit code: %w", err)
	}
	trimmed := strings.TrimSpace(string(content))
	if trimmed == "" {
		return 0, false, nil
	}
	exitCode, err := strconv.Atoi(trimmed)
	if err != nil {
		return 0, false, fmt.Errorf("parse exit code %q: %w", trimmed, err)
	}
	return exitCode, true, nil
}
