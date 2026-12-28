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

//go:build windows

package nethost

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/internal/network/usernet"
	"golang.org/x/sys/windows"
)

const (
	startTimeout = 15 * time.Second
	logFileMode  = 0o600
	logFileFlags = os.O_CREATE | os.O_WRONLY | os.O_TRUNC
)

type Process struct {
	client  *usernet.Client
	command *exec.Cmd
	input   io.WriteCloser
	job     windows.Handle
	account *windows.SID
	exited  chan struct{}
	failure error
}

func Start(ctx context.Context, directory string) (_ *Process, returnErr error) {
	executable, err := currentExecutable()
	if err != nil {
		return nil, err
	}
	account, err := restrictedIdentity()
	if err != nil {
		return nil, err
	}
	defer func() { returnErr = errors.Join(returnErr, account.token.Close()) }()
	if err := errors.Join(account.allowExecutable(executable), prepareDirectory(directory, account.account)); err != nil {
		return nil, err
	}
	output, err := os.OpenFile(filepath.Join(directory, logFileName), logFileFlags, logFileMode)
	if err != nil {
		return nil, fmt.Errorf("open the network process log: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, output.Close()) }()
	command := &exec.Cmd{
		Path: executable, Args: []string{hostName}, Dir: directory, Env: []string{}, Stderr: output, SysProcAttr: account.attributes(),
	}
	input, err := command.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("open the network process input: %w", err)
	}
	answers, err := command.StdoutPipe()
	if err != nil {
		return nil, errors.Join(fmt.Errorf("open the network process output: %w", err), input.Close())
	}
	if err := command.Start(); err != nil {
		return nil, fmt.Errorf("start the network process: %w", err)
	}
	sockets := Sockets(directory)
	process := &Process{
		client: usernet.NewClient(sockets), command: command, input: input, account: account.account, exited: make(chan struct{}),
	}
	if err := process.begin(ctx, sockets, answers); err != nil {
		return nil, errors.Join(err, command.Process.Kill(), command.Wait(), process.releaseJob())
	}
	go process.wait()
	return process, nil
}

func (p *Process) begin(ctx context.Context, sockets usernet.Sockets, answers io.Reader) error {
	job, err := confine(p.command.Process.Pid)
	if err != nil {
		return err
	}
	p.job = job
	if err := verifyConfinement(p.command.Process.Pid, job, p.account); err != nil {
		return err
	}
	if err := json.NewEncoder(p.input).Encode(sockets); err != nil {
		return fmt.Errorf("send the network request: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, startTimeout)
	defer cancel()
	outcome := make(chan error, 1)
	go func() { outcome <- readAnswer(answers) }()
	select {
	case err := <-outcome:
		if err != nil {
			return err
		}
	case <-ctx.Done():
		return fmt.Errorf("wait for the network process: %w", context.Cause(ctx))
	}
	return p.client.Ready(ctx)
}

func readAnswer(answers io.Reader) error {
	var result response
	if err := json.NewDecoder(answers).Decode(&result); err != nil {
		return fmt.Errorf("read the network process answer: %w", err)
	}
	if result.Error != "" {
		return errors.New(result.Error)
	}
	return nil
}

func (p *Process) wait() {
	p.failure = errors.Join(p.command.Wait(), p.releaseJob())
	close(p.exited)
}

func (p *Process) releaseJob() error {
	if p.job == 0 {
		return nil
	}
	if err := windows.CloseHandle(p.job); err != nil {
		return fmt.Errorf("release the network process job: %w", err)
	}
	return nil
}

func (p *Process) Client() *usernet.Client {
	return p.client
}

func (p *Process) Exited() <-chan struct{} {
	return p.exited
}

func (p *Process) Failure() error {
	<-p.exited
	return p.failure
}

func (p *Process) Stop(ctx context.Context) error {
	if err := p.input.Close(); err != nil && !errors.Is(err, os.ErrClosed) {
		return fmt.Errorf("ask the network process to stop: %w", err)
	}
	select {
	case <-p.exited:
		return p.failure
	case <-ctx.Done():
	}
	if err := p.command.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
		return fmt.Errorf("stop the network process: %w", err)
	}
	<-p.exited
	return nil
}
