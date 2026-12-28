// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package interpreter

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"syscall"

	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/shell"
)

const (
	initialLineBuffer = 64 << 10
	maximumLineLength = 1 << 20
)

type childOutput struct {
	worker    *worker
	chunkType string
	decoder   *shell.UTF8Decoder
}

func (o *childOutput) Write(data []byte) (int, error) {
	if text := o.decoder.Write(data); text != "" {
		o.worker.emit(&OutputMessage{Type: o.chunkType, Text: text})
	}
	return len(data), nil
}

func (w *worker) relayOutput(output *shell.PipeStream) {
	if err := output.Pump(); err != nil && !errors.Is(err, os.ErrClosed) {
		w.logger.Debug("Failed to relay interpreter output", "error", err)
	}
}

func (w *worker) drainOutputs() {
	for _, output := range w.outputs {
		if err := output.Drain(); err != nil {
			w.logger.Debug("Failed to drain interpreter output", "error", err)
		}
	}
}

func (w *worker) send(command WorkerCommand) error {
	data, err := json.Marshal(command)
	if err != nil {
		return fmt.Errorf("encode the interpreter command: %w", err)
	}
	if _, err := w.commands.Write(append(data, '\n')); err != nil {
		return fmt.Errorf("send the interpreter command: %w", err)
	}
	return nil
}

func (w *worker) readMessages(ended chan<- struct{}) {
	defer close(ended)
	scanner := bufio.NewScanner(w.messages)
	scanner.Buffer(make([]byte, initialLineBuffer), maximumLineLength)
	for scanner.Scan() {
		var message OutputMessage
		if err := json.Unmarshal(scanner.Bytes(), &message); err != nil {
			w.logger.Error("Failed to parse an interpreter message", "error", err)
			continue
		}
		w.handleMessage(&message)
	}
	switch err := scanner.Err(); {
	case err == nil:
	case errors.Is(err, os.ErrDeadlineExceeded):
		w.logger.Debug("Interpreter messages were still held open after the worker ended")
	default:
		w.logger.Error("Failed to read from the interpreter worker; stopping it", "error", err)
		w.signal(syscall.SIGKILL)
	}
}

func (w *worker) handleMessage(message *OutputMessage) {
	w.drainOutputs()
	w.emit(message)
	if message.Type != ChunkTypeControl {
		return
	}
	switch message.Text {
	case ControlChunkTypeCompleted:
		w.finish(executionCompleted)
	case ControlChunkTypeInterrupted:
		w.finish(executionTimedOut)
	}
}

func (w *worker) emit(message *OutputMessage) {
	w.mu.Lock()
	current := w.active
	w.mu.Unlock()
	if current == nil {
		return
	}
	encoded, err := json.Marshal(message)
	if err != nil {
		w.logger.Error("Failed to serialize interpreter output", "error", err)
		return
	}
	current.client.Send(httpx.TextMessage, encoded)
}
