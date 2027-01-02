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

package cpio

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"strconv"
)

const (
	hexadecimal      = 16
	fieldBits        = 32
	maximumNameBytes = 4096
)

var ErrFormat = errors.New("the cpio archive is malformed")

type Reader struct {
	input     io.Reader
	remaining int64
	padding   int64
}

func NewReader(input io.Reader) *Reader {
	return &Reader{input: input}
}

func (r *Reader) Next() (Header, error) {
	if err := r.skip(r.remaining + r.padding); err != nil {
		return Header{}, err
	}
	r.remaining, r.padding = 0, 0
	fields, err := r.fields()
	if err != nil {
		return Header{}, err
	}
	name, err := r.name(int64(fields[nameField]))
	if err != nil {
		return Header{}, err
	}
	if name == trailerName {
		return Header{}, io.EOF
	}
	mode, err := fileMode(fields[modeField])
	if err != nil {
		return Header{}, fmt.Errorf("%s: %w", name, err)
	}
	r.remaining = int64(fields[sizeField])
	r.padding = padding(r.remaining)
	return Header{Name: name, Mode: mode, Size: r.remaining}, nil
}

func (r *Reader) Read(buffer []byte) (int, error) {
	if r.remaining == 0 {
		return 0, io.EOF
	}
	read, err := r.input.Read(buffer[:min(int64(len(buffer)), r.remaining)])
	r.remaining -= int64(read)
	if errors.Is(err, io.EOF) && r.remaining > 0 {
		return read, io.ErrUnexpectedEOF
	}
	return read, err
}

func (r *Reader) fields() ([headerFields]uint32, error) {
	var fields [headerFields]uint32
	header := make([]byte, headerBytes)
	if err := r.fill(header); err != nil {
		return fields, err
	}
	if string(header[:len(magic)]) != magic {
		return fields, fmt.Errorf("%w: unknown header", ErrFormat)
	}
	for index := range fields {
		start := len(magic) + index*headerFieldSize
		value, err := strconv.ParseUint(string(header[start:start+headerFieldSize]), hexadecimal, fieldBits)
		if err != nil {
			return fields, fmt.Errorf("%w: %w", ErrFormat, err)
		}
		fields[index] = uint32(value)
	}
	return fields, nil
}

func (r *Reader) name(length int64) (string, error) {
	if length == 0 || length > maximumNameBytes {
		return "", fmt.Errorf("%w: an entry name has %d bytes", ErrFormat, length)
	}
	name := make([]byte, length)
	if err := r.fill(name); err != nil {
		return "", err
	}
	if err := r.skip(padding(int64(headerBytes) + length)); err != nil {
		return "", err
	}
	return string(name[:length-1]), nil
}

func (r *Reader) fill(buffer []byte) error {
	_, err := io.ReadFull(r.input, buffer)
	return truncated(err)
}

func (r *Reader) skip(length int64) error {
	_, err := io.CopyN(io.Discard, r.input, length)
	return truncated(err)
}

func truncated(err error) error {
	if errors.Is(err, io.EOF) {
		return io.ErrUnexpectedEOF
	}
	return err
}

func fileMode(mode uint32) (fs.FileMode, error) {
	permissions := fs.FileMode(mode).Perm()
	switch mode & typeMask {
	case directoryType:
		return fs.ModeDir | permissions, nil
	case regularFileType:
		return permissions, nil
	default:
		return 0, fmt.Errorf("%w: the entry type %o is not supported", ErrFormat, mode&typeMask)
	}
}
