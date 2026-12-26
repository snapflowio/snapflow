// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"errors"
	"fmt"
	"io"
	"os"
	"sync"
	"syscall"

	"golang.org/x/sys/unix"
)

const pipeChunkSize = 32 << 10

type PipeStream struct {
	mu     sync.Mutex
	reader *os.File
	raw    syscall.RawConn
	output io.Writer
	buffer []byte
}

type chunkResult int

const (
	chunkRead chunkResult = iota
	chunkPending
	chunkEnded
)

func NewPipeStream(reader *os.File, output io.Writer) (*PipeStream, error) {
	raw, err := reader.SyscallConn()
	if err != nil {
		return nil, fmt.Errorf("access %s: %w", reader.Name(), err)
	}
	return &PipeStream{reader: reader, raw: raw, output: output, buffer: make([]byte, pipeChunkSize)}, nil
}

func (p *PipeStream) Pump() error {
	var readErr error
	err := p.raw.Read(func(fd uintptr) bool {
		for {
			p.mu.Lock()
			_, result, err := p.readChunk(int(fd), len(p.buffer))
			p.mu.Unlock()
			switch {
			case err != nil:
				readErr = err
				return true
			case result == chunkEnded:
				return true
			case result == chunkPending:
				return false
			}
		}
	})
	return errors.Join(err, readErr)
}

func (p *PipeStream) Drain() error {
	p.mu.Lock()
	defer p.mu.Unlock()
	var drainErr error
	if err := p.raw.Control(func(fd uintptr) { drainErr = p.drainPending(int(fd)) }); err != nil {
		return fmt.Errorf("access %s: %w", p.reader.Name(), err)
	}
	return drainErr
}

func (p *PipeStream) Close() error {
	return p.reader.Close()
}

func (p *PipeStream) drainPending(fd int) error {
	pending, err := unix.IoctlGetInt(fd, unix.TIOCINQ)
	if err != nil {
		return fmt.Errorf("inspect %s: %w", p.reader.Name(), err)
	}
	for pending > 0 {
		read, result, err := p.readChunk(fd, min(pending, len(p.buffer)))
		if err != nil || result != chunkRead {
			return err
		}
		pending -= read
	}
	return nil
}

func (p *PipeStream) readChunk(fd, limit int) (int, chunkResult, error) {
	read, err := unix.Read(fd, p.buffer[:limit])
	switch {
	case errors.Is(err, unix.EAGAIN):
		return 0, chunkPending, nil
	case errors.Is(err, unix.EINTR):
		return 0, chunkRead, nil
	case err != nil:
		return 0, chunkRead, fmt.Errorf("read %s: %w", p.reader.Name(), err)
	case read == 0:
		return 0, chunkEnded, nil
	}
	if _, err := p.output.Write(p.buffer[:read]); err != nil {
		return read, chunkRead, fmt.Errorf("record %s: %w", p.reader.Name(), err)
	}
	return read, chunkRead, nil
}
