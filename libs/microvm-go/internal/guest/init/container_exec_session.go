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

//go:build linux

package guestinit

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"slices"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	containerNotRunningCode = "CONTAINER_NOT_RUNNING"
	execCgroupPattern       = "snapflow-exec-*"
	execCgroupRemovalWindow = 5 * time.Second
	execCgroupRemovalPoll   = 10 * time.Millisecond
)

func (p *podSupervisor) ExecContainer(
	ctx context.Context,
	request microvm.ExecRequest,
	stdin io.Reader,
	stdout, stderr io.Writer,
) (microvm.ExecResult, error) {
	container, pid, err := p.execTarget(request.Container)
	if err != nil {
		return microvm.ExecResult{}, err
	}
	group, err := container.runtime.cgroup.createTemporary(execCgroupPattern)
	if err != nil {
		return microvm.ExecResult{}, err
	}
	session := &execSession{children: p.children, group: group, stdin: stdin, stdout: stdout, stderr: stderr}
	result, runErr := session.run(ctx, container.runtime.commandRequest(pid, request), request.Timeout)
	return result, errors.Join(runErr, group.removeEmptied())
}

func (p *podSupervisor) execTarget(name string) (*containerSupervisor, int, error) {
	index := slices.IndexFunc(p.configuredContainers(), func(container *containerSupervisor) bool { return container.name() == name })
	if index < 0 {
		return nil, 0, &guest.ControlProblem{Status: http.StatusNotFound, Code: containerNotFoundCode, Message: "The pod has no container named " + name}
	}
	container := p.containers[index]
	container.mu.Lock()
	run := container.run
	container.mu.Unlock()
	if run == nil || run.hasExited() {
		return nil, 0, &guest.ControlProblem{Status: http.StatusConflict, Code: containerNotRunningCode, Message: "Container " + name + " is not running"}
	}
	return container, run.pid, nil
}

func (rt *containerRuntime) commandRequest(pid int, request microvm.ExecRequest) containerExecRequest {
	command := rt.execRequest(pid, request.Command)
	command.Launch.Env = overrideEnvironment(command.Launch.Env, request.Env)
	if request.User != "" {
		command.Launch.User = request.User
	}
	if request.Workdir != "" {
		command.Launch.Workdir = request.Workdir
	}
	return command
}

func overrideEnvironment(entries []string, overrides map[string]string) []string {
	kept := slices.DeleteFunc(slices.Clone(entries), func(entry string) bool {
		name, _, _ := strings.Cut(entry, "=")
		_, overridden := overrides[name]
		return overridden
	})
	return append(kept, environmentEntries(overrides)...)
}

type execSession struct {
	children *childReaper
	group    cgroup
	stdin    io.Reader
	stdout   io.Writer
	stderr   io.Writer

	failOnce sync.Once
	failure  error
}

func (s *execSession) run(ctx context.Context, request containerExecRequest, timeout time.Duration) (microvm.ExecResult, error) {
	pipes, err := openExecPipes()
	if err != nil {
		return microvm.ExecResult{}, err
	}
	command := &exec.Cmd{Path: selfExecutablePath, Stdin: pipes.stdin.child, Stdout: pipes.stdout.child, Stderr: pipes.stderr.child}
	if err := errors.Join(startInContainer(s.children, command, s.group, request), pipes.closeChildEnds()); err != nil {
		return microvm.ExecResult{}, errors.Join(fmt.Errorf("start the command: %w", err), s.group.kill(), pipes.closeParentEnds())
	}
	deadline, cancelDeadline := context.WithTimeout(ctx, timeout)
	defer cancelDeadline()
	stopKilling := context.AfterFunc(deadline, func() { s.abort(nil) })
	input := make(chan struct{})
	go func() {
		defer close(input)
		s.feed(pipes.stdin.parent)
	}()
	var outputs sync.WaitGroup
	outputs.Go(func() { s.collect(s.stdout, pipes.stdout.parent) })
	outputs.Go(func() { s.collect(s.stderr, pipes.stderr.parent) })

	code, waitErr := s.children.wait(command)
	killErr := s.group.kill()
	outputs.Wait()
	if code == 0 && waitErr == nil {
		select {
		case <-input:
		case <-deadline.Done():
		}
	}
	stopKilling()
	if err := errors.Join(waitErr, killErr, s.failed(), context.Cause(ctx)); err != nil {
		return microvm.ExecResult{}, err
	}
	return microvm.ExecResult{ExitCode: code, TimedOut: deadline.Err() != nil}, nil
}

func (s *execSession) feed(stdin *os.File) {
	source := &trackedReader{source: s.stdin}
	_, copyErr := io.Copy(stdin, source)
	if source.err != nil {
		s.abort(fmt.Errorf("read command input: %w", source.err))
		if err := stdin.Close(); err != nil {
			logging.Log("close the input of a killed command: %v", err)
		}
		return
	}
	closeErr := stdin.Close()
	if copyErr != nil {
		_, copyErr = io.Copy(io.Discard, source)
	}
	if err := errors.Join(copyErr, closeErr); err != nil {
		s.abort(fmt.Errorf("deliver command input: %w", err))
	}
}

func (s *execSession) collect(sink io.Writer, output *os.File) {
	_, copyErr := io.Copy(sink, output)
	if err := errors.Join(copyErr, output.Close()); err != nil {
		s.abort(fmt.Errorf("deliver command output: %w", err))
	}
}

func (s *execSession) abort(cause error) {
	s.failOnce.Do(func() { s.failure = cause })
	if err := s.group.kill(); err != nil && !errors.Is(err, os.ErrNotExist) {
		logging.Log("kill a command: %v", err)
	}
}

func (s *execSession) failed() error {
	s.failOnce.Do(func() {})
	return s.failure
}

type trackedReader struct {
	source io.Reader
	err    error
}

func (r *trackedReader) Read(destination []byte) (int, error) {
	count, err := r.source.Read(destination)
	if err != nil && !errors.Is(err, io.EOF) {
		r.err = err
	}
	return count, err
}

type execPipe struct {
	parent *os.File
	child  *os.File
}

type execPipes struct {
	stdin  execPipe
	stdout execPipe
	stderr execPipe
}

func openExecPipes() (execPipes, error) {
	stdin, stdinWriter, stdinErr := os.Pipe()
	stdoutReader, stdout, stdoutErr := os.Pipe()
	stderrReader, stderr, stderrErr := os.Pipe()
	pipes := execPipes{
		stdin:  execPipe{parent: stdinWriter, child: stdin},
		stdout: execPipe{parent: stdoutReader, child: stdout},
		stderr: execPipe{parent: stderrReader, child: stderr},
	}
	if err := errors.Join(stdinErr, stdoutErr, stderrErr); err != nil {
		return execPipes{}, errors.Join(fmt.Errorf("create command pipes: %w", err), closeOpened(stdin, stdinWriter, stdoutReader, stdout, stderrReader, stderr))
	}
	return pipes, nil
}

func (p execPipes) closeChildEnds() error {
	return closeOpened(p.stdin.child, p.stdout.child, p.stderr.child)
}

func (p execPipes) closeParentEnds() error {
	return closeOpened(p.stdin.parent, p.stdout.parent, p.stderr.parent)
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

func (group cgroup) createTemporary(pattern string) (cgroup, error) {
	directory, err := os.MkdirTemp(string(group), pattern)
	if err != nil {
		return "", fmt.Errorf("create a cgroup below %s: %w", group, err)
	}
	return cgroup(directory), nil
}

func (group cgroup) removeEmptied() error {
	deadline := time.Now().Add(execCgroupRemovalWindow)
	for {
		err := group.remove()
		if err == nil || !errors.Is(err, syscall.EBUSY) || time.Now().After(deadline) {
			return err
		}
		time.Sleep(execCgroupRemovalPoll)
	}
}
