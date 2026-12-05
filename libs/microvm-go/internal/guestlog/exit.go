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

package guestlog

import (
	"errors"
	"fmt"
	"io"
	"os"
	"strconv"
	"strings"
)

const (
	exitPrefix              = "SNAPFLOW-EXIT "
	DefaultTailSize         = int64(8192)
	maximumExitMessageBytes = 1024
)

type Exit struct {
	Code         int
	GenerationID string
	Message      string
}

func FormatExit(record Exit) string {
	record.Message = truncateUTF8(record.Message, maximumExitMessageBytes)
	return fmt.Sprintf("%scode=%d generation=%q message=%q", exitPrefix, record.Code, record.GenerationID, record.Message)
}

func ParseExit(line string) (Exit, bool) {
	line = strings.TrimSpace(line)
	_, value, found := strings.Cut(line, exitPrefix)
	if !found {
		return Exit{}, false
	}
	if !strings.HasPrefix(value, "code=") {
		return Exit{}, false
	}
	value = strings.TrimPrefix(value, "code=")
	codeValue, remainder, found := strings.Cut(value, " ")
	if !found {
		code, err := strconv.Atoi(value)
		return Exit{Code: code}, err == nil
	}
	code, err := strconv.Atoi(codeValue)
	if err != nil {
		return Exit{}, false
	}
	record := Exit{Code: code}
	generationValue, remainder, found := strings.Cut(remainder, " ")
	if !found || !strings.HasPrefix(generationValue, "generation=") {
		return Exit{}, false
	}
	generation, err := strconv.Unquote(strings.TrimPrefix(generationValue, "generation="))
	if err != nil || generation == "" {
		return Exit{}, false
	}
	record.GenerationID = generation
	if messageValue, ok := strings.CutPrefix(remainder, "message="); ok {
		if message, unquoteErr := strconv.Unquote(messageValue); unquoteErr == nil {
			record.Message = Line(message, maximumExitMessageBytes)
		} else {
			record.Message = Line(
				strings.Trim(messageValue, "\""),
				maximumExitMessageBytes,
			)
		}
	}
	return record, true
}

func truncateUTF8(value string, maximumBytes int) string {
	if maximumBytes <= 0 {
		return ""
	}
	if len(value) <= maximumBytes {
		return value
	}
	var result strings.Builder
	result.Grow(maximumBytes)
	for _, character := range value {
		encoded := string(character)
		if result.Len()+len(encoded) > maximumBytes {
			break
		}
		result.WriteString(encoded)
	}
	return result.String()
}

func ReadLatestExit(path string, tailSize int64, generationID string) (Exit, bool, error) {
	if tailSize <= 0 {
		tailSize = DefaultTailSize
	}
	data, err := ReadTail(path, tailSize)
	if err != nil {
		return Exit{}, false, err
	}
	lines := strings.Split(string(data), "\n")
	for index := len(lines) - 1; index >= 0; index-- {
		if record, ok := ParseExit(lines[index]); ok && (generationID == "" || record.GenerationID == generationID) {
			return record, true, nil
		}
	}
	return Exit{}, false, nil
}

func ReadTail(path string, size int64) (data []byte, returnErr error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer func() {
		returnErr = errors.Join(returnErr, file.Close())
	}()
	info, err := file.Stat()
	if err != nil {
		return nil, err
	}
	offset := max(info.Size()-size, 0)
	if offset > 0 {
		if _, err := file.Seek(offset, io.SeekStart); err != nil {
			return nil, err
		}
	}
	return io.ReadAll(file)
}
