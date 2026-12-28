// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package interpreter

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"slices"
	"sync"
	"syscall"
	"time"

	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/shell"
	"golang.org/x/sys/unix"
)

const (
	workerScriptName       = "snapflow_repl_worker.py"
	workerScriptPath       = "/proc/self/fd/3"
	unbufferedPythonOutput = "-u"
)

//go:embed repl_worker.py
var pythonWorkerScript string

func pythonCandidates() []string {
	return []string{"python3", "python"}
}

type worker struct {
	logger   *slog.Logger
	cmd      *exec.Cmd
	cancel   context.CancelFunc
	commands *os.File
	messages *os.File
	outputs  []*shell.PipeStream
	queue    chan execJob
	done     chan struct{}

	mu     sync.Mutex
	active *execution
}

type pipe struct {
	reader *os.File
	writer *os.File
}

func startWorker(ctx context.Context, user guestenv.User, cwd string, logger *slog.Logger) (*worker, error) {
	created := &worker{logger: logger, queue: make(chan execJob, jobQueueCapacity), done: make(chan struct{})}
	inherited, err := created.prepare(ctx, user, cwd)
	if err == nil {
		err = guestenv.Start(created.cmd)
	}
	closeErr := closeFiles(inherited)
	if err != nil {
		if created.cancel != nil {
			created.cancel()
		}
		return nil, errors.Join(err, closeErr, created.closePipes())
	}
	if closeErr != nil {
		logger.Debug("Failed to close the worker's side of the interpreter pipes", "error", closeErr)
	}
	logger.Debug("Started interpreter worker", "pid", created.cmd.Process.Pid)
	for _, output := range created.outputs {
		go created.relayOutput(output)
	}
	return created, nil
}

func (w *worker) prepare(ctx context.Context, user guestenv.User, cwd string) ([]*os.File, error) {
	script, err := workerScript()
	if err != nil {
		return nil, err
	}
	inherited := []*os.File{script}
	commands, err := openPipe()
	if err != nil {
		return inherited, err
	}
	w.commands = commands.writer
	inherited = append(inherited, commands.reader)
	messages, err := openPipe()
	if err != nil {
		return inherited, err
	}
	w.messages = messages.reader
	inherited = append(inherited, messages.writer)
	extraFiles := slices.Clone(inherited)
	stdout, err := w.captureOutput(ChunkTypeStdout)
	if err != nil {
		return inherited, err
	}
	inherited = append(inherited, stdout)
	stderr, err := w.captureOutput(ChunkTypeStderr)
	if err != nil {
		return inherited, err
	}
	inherited = append(inherited, stderr)

	processContext, cancel := context.WithCancel(context.WithoutCancel(ctx))
	w.cancel = cancel
	w.cmd = exec.CommandContext(processContext, detectPythonCommand(), unbufferedPythonOutput, workerScriptPath)
	w.cmd.ExtraFiles = extraFiles
	w.cmd.Dir = cwd
	w.cmd.Stdout = stdout
	w.cmd.Stderr = stderr
	user.Configure(w.cmd)
	return inherited, nil
}

func (w *worker) captureOutput(chunkType string) (*os.File, error) {
	opened, err := openPipe()
	if err != nil {
		return nil, err
	}
	stream, err := shell.NewPipeStream(opened.reader, &childOutput{worker: w, chunkType: chunkType, decoder: shell.NewUTF8Decoder()})
	if err != nil {
		return nil, errors.Join(err, opened.reader.Close(), opened.writer.Close())
	}
	w.outputs = append(w.outputs, stream)
	return opened.writer, nil
}

func (w *worker) closePipes() error {
	var err error
	for _, file := range []*os.File{w.commands, w.messages} {
		if file != nil {
			err = errors.Join(err, file.Close())
		}
	}
	for _, output := range w.outputs {
		err = errors.Join(err, output.Close())
	}
	return err
}

func openPipe() (pipe, error) {
	reader, writer, err := os.Pipe()
	if err != nil {
		return pipe{}, fmt.Errorf("open a worker pipe: %w", err)
	}
	return pipe{reader: reader, writer: writer}, nil
}

func closeFiles(files []*os.File) error {
	var err error
	for _, file := range files {
		err = errors.Join(err, file.Close())
	}
	return err
}

func workerScript() (*os.File, error) {
	descriptor, err := unix.MemfdCreate(workerScriptName, unix.MFD_CLOEXEC)
	if err != nil {
		return nil, fmt.Errorf("create the interpreter worker script: %w", err)
	}
	script := os.NewFile(uintptr(descriptor), workerScriptName)
	if _, err := script.WriteString(pythonWorkerScript); err != nil {
		return nil, errors.Join(fmt.Errorf("write the interpreter worker script: %w", err), script.Close())
	}
	return script, nil
}

func detectPythonCommand() string {
	candidates := pythonCandidates()
	for _, candidate := range candidates {
		if _, err := guestenv.LookPath(candidate); err == nil {
			return candidate
		}
	}
	return candidates[0]
}

func (w *worker) monitor(deactivate func()) {
	messagesRead := make(chan struct{})
	go w.readMessages(messagesRead)
	waitErr := w.cmd.Wait()
	w.cancel()
	if err := w.messages.SetReadDeadline(time.Now().Add(gracePeriod)); err != nil {
		w.logger.Debug("Failed to bound the remaining interpreter messages", "error", err)
	}
	<-messagesRead
	w.drainOutputs()
	deactivate()
	w.finish(executionLost)
	close(w.done)
	w.logger.Debug("Interpreter worker ended", "state", w.cmd.ProcessState.String(), "error", waitErr)
	if err := w.closePipes(); err != nil {
		w.logger.Debug("Failed to close the interpreter pipes", "error", err)
	}
}

func (w *worker) stop() {
	w.signal(syscall.SIGTERM)
	select {
	case <-w.done:
	case <-time.After(gracePeriod):
		w.logger.Debug("Interpreter worker did not stop in time and is killed")
		w.cancel()
		<-w.done
	}
}

func (w *worker) signal(signal syscall.Signal) {
	if err := w.cmd.Process.Signal(signal); err != nil && !errors.Is(err, os.ErrProcessDone) {
		w.logger.Debug("Failed to signal the interpreter worker", "signal", signal, "error", err)
	}
}
