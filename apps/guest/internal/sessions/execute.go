// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"syscall"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/shell"
)

const (
	scriptFileMode = 0o600
	commandLogMode = 0o600
	cancelledExit  = 1
	syncInputOpen  = `cat /dev/null > "$ip" & ip_pid=$!`
	syncInputClose = `kill "$ip_pid" 2>/dev/null; wait "$ip_pid" 2>/dev/null`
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

func (s *Service) Execute(sessionID, commandID, script string, async, suppressInputEcho bool) (*StartedCommand, error) {
	found, err := s.lookup(sessionID)
	if err != nil {
		return nil, err
	}
	if found.hasEnded() {
		return nil, httperror.NewGone(errSessionEnded)
	}
	if commandID == "" {
		commandID = uuid.NewString()
	}
	if err := ValidateID(commandID); err != nil {
		return nil, err
	}
	if found.input() == nil {
		return nil, httperror.NewBadRequest(errSessionStarting)
	}
	dir := filepath.Join(found.dir, uuid.NewString())
	created := &command{
		id: commandID, text: script, suppressInputEcho: suppressInputEcho, dir: dir,
		log: newMarkedLog(shell.MaxCapturedOutputBytes), finished: make(chan struct{}),
	}
	if !found.commands.SetIfAbsent(commandID, created) {
		return nil, httperror.NewConflict(errors.New("command with the given ID already exists"))
	}
	output, err := startRelay(created, found.user, async, s.logger)
	if err != nil {
		found.commands.Pop(commandID)
		created.complete(cancelledExit, err)
		return nil, httperror.NewBadRequest(err)
	}
	if err := found.write(wrapCommand(created, async)); err != nil {
		found.commands.Pop(commandID)
		created.complete(cancelledExit, err)
		cause := errors.Join(fmt.Errorf("write command: %w", err), output.release())
		if errors.Is(err, os.ErrClosed) || errors.Is(err, syscall.EPIPE) || found.hasEnded() {
			return nil, httperror.NewGone(errors.Join(errSessionEnded, cause))
		}
		return nil, httperror.NewBadRequest(cause)
	}
	go s.settle(found, created, output)
	return &StartedCommand{session: found, command: created}, nil
}

func (s *Service) settle(found *session, created *command, output *relay) {
	exitCode, finishErr := output.awaitExit(found.ended)
	if finishErr != nil {
		exitCode = found.shellExitCode()
	}
	finishErr = errors.Join(finishErr, output.drain())
	if finishErr != nil {
		s.logger.Debug("Failed to finish command", "sessionId", found.id, "commandId", created.id, "error", finishErr)
	}
	created.complete(exitCode, finishErr)
	if err := output.release(); err != nil {
		s.logger.Debug("Failed to release command output", "sessionId", found.id, "commandId", created.id, "error", err)
	}
	s.retain(found, created)
}

func createCommandLog(created *command) (*os.File, error) {
	if err := os.MkdirAll(created.dir, sessionDirectoryMode); err != nil {
		return nil, fmt.Errorf("create command log directory: %w", err)
	}
	logFile, err := os.OpenFile(created.outputPath(), os.O_CREATE|os.O_TRUNC|os.O_WRONLY|os.O_APPEND, commandLogMode)
	if err != nil {
		return nil, fmt.Errorf("create command log: %w", err)
	}
	return logFile, nil
}

func prepareCommandFiles(created *command, user guestenv.User) error {
	if err := user.MkdirAll(created.dir, sessionDirectoryMode); err != nil {
		return fmt.Errorf("create command directory: %w", err)
	}
	if err := os.WriteFile(created.scriptPath(), []byte(created.text), scriptFileMode); err != nil {
		return fmt.Errorf("write command script: %w", err)
	}
	if err := user.Own(created.scriptPath()); err != nil {
		return err
	}
	for _, path := range created.pipePaths() {
		if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("remove stale %s: %w", path, err)
		}
		if err := syscall.Mkfifo(path, pipeMode); err != nil {
			return fmt.Errorf("create %s: %w", path, err)
		}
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
		shell.Quote(created.inputPath()),
		inputOpen,
		shell.Quote(created.scriptPath()),
		shell.Quote(created.stdoutPath()),
		shell.Quote(created.stderrPath()),
		inputClose,
		shell.Quote(created.statusPath()),
	)
}

type StartedCommand struct {
	session *session
	command *command
}

func (c *StartedCommand) ID() string {
	return c.command.id
}

func (c *StartedCommand) Wait(ctx context.Context) (*Execution, error) {
	select {
	case <-c.command.finished:
	case <-ctx.Done():
		return nil, httperror.NewRequestTimeout(fmt.Errorf("wait for command %s: %w", c.command.id, ctx.Err()))
	}
	if c.command.finishErr == nil {
		return collectExecution(c.command)
	}
	if c.session.hasEnded() {
		return nil, httperror.NewGone(errSessionEnded)
	}
	return nil, httperror.NewBadRequest(c.command.finishErr)
}

func collectExecution(created *command) (*Execution, error) {
	log, truncated, err := shell.ReadTail(created.outputPath(), shell.MaxCapturedOutputBytes)
	if err != nil {
		return nil, httperror.NewBadRequest(fmt.Errorf("read command log: %w", err))
	}
	output, stdout, stderr := Demux(log)
	return &Execution{
		Output:    string(output),
		Stdout:    string(stdout),
		Stderr:    string(stderr),
		ExitCode:  created.exitCode,
		Truncated: truncated || created.log.isTruncated(),
	}, nil
}
