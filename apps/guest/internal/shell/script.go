// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"syscall"
	"time"

	"github.com/snapflowio/guest/internal/guestenv"
)

const (
	scriptDescriptorPath = "/proc/self/fd/3"
)

type Script struct {
	Script  string
	Dir     string
	Envs    map[string]string
	Timeout time.Duration
	User    guestenv.User
}

type Result struct {
	Output    []byte
	Stdout    []byte
	Stderr    []byte
	ExitCode  int
	TimedOut  bool
	Truncated bool
}

func Run(ctx context.Context, script Script) (Result, error) {
	if script.Timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, script.Timeout)
		defer cancel()
	}
	scriptReader, scriptWriter, err := os.Pipe()
	if err != nil {
		return Result{}, fmt.Errorf("open the script pipe: %w", err)
	}
	if err := script.User.OwnFile(scriptReader); err != nil {
		return Result{}, errors.Join(err, scriptReader.Close(), scriptWriter.Close())
	}
	output := &capturedOutput{}
	stdout, stdoutErr := output.capture(&output.stdout)
	stderr, stderrErr := output.capture(&output.stderr)
	if err := errors.Join(stdoutErr, stderrErr); err != nil {
		return Result{}, errors.Join(fmt.Errorf("open the output pipes: %w", err), closeFiles(scriptReader, scriptWriter, stdout, stderr))
	}
	cmd := exec.CommandContext(ctx, scriptShell(), scriptDescriptorPath)
	cmd.ExtraFiles = []*os.File{scriptReader}
	cmd.Dir = script.Dir
	cmd.Stdout = stdout
	cmd.Stderr = stderr
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL) }
	script.User.Configure(cmd)
	ApplyEnvs(cmd, script.Envs)
	startErr := guestenv.Start(cmd)
	closeErr := closeFiles(scriptReader, stdout, stderr)
	if startErr != nil {
		return Result{}, errors.Join(startErr, closeErr, scriptWriter.Close())
	}
	written := make(chan error, 1)
	go func() { written <- writeScript(scriptWriter, script.Script) }()
	exitCode, waitErr := ExitCode(cmd.Wait())
	output.detach()
	if waitErr != nil {
		exitCode = FailedExitCode
	}
	if err := errors.Join(closeErr, <-written); err != nil {
		return Result{}, err
	}
	return Result{
		Output:    output.combined.Bytes(),
		Stdout:    output.stdout.Bytes(),
		Stderr:    output.stderr.Bytes(),
		ExitCode:  exitCode,
		TimedOut:  errors.Is(ctx.Err(), context.DeadlineExceeded),
		Truncated: output.truncated,
	}, nil
}

func closeFiles(files ...*os.File) error {
	var failures []error
	for _, file := range files {
		if file != nil {
			failures = append(failures, file.Close())
		}
	}
	return errors.Join(failures...)
}

func writeScript(writer *os.File, script string) error {
	_, err := io.WriteString(writer, script)
	if errors.Is(err, syscall.EPIPE) {
		err = nil
	}
	if err != nil {
		err = fmt.Errorf("send the script to the shell: %w", err)
	}
	return errors.Join(err, writer.Close())
}
