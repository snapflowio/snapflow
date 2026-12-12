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
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	exitPrefix              = "SNAPFLOW-EXIT "
	DefaultTailSize         = int64(8192)
	maximumExitMessageBytes = 1024
	exitFieldSeparator      = " "
	exitValueSeparator      = "="
	exitQuote               = "\""
	exitFieldCode           = "code"
	exitFieldGeneration     = "generation"
	exitFieldReason         = "reason"
	exitFieldSignal         = "signal"
	exitFieldRestarts       = "restarts"
	exitFieldLimitReached   = "restartLimitReached"
	exitFieldMessage        = "message"
)

func exitReasons() []guest.TerminationReason {
	return []guest.TerminationReason{
		guest.TerminationCompleted,
		guest.TerminationFailed,
		guest.TerminationGracefulStopped,
		guest.TerminationKilledAfterGrace,
		guest.TerminationOOMKilled,
		guest.TerminationForceStopped,
		guest.TerminationCrashed,
	}
}

type Exit struct {
	Code                int
	GenerationID        string
	Message             string
	Signal              string
	Reason              guest.TerminationReason
	Restarts            int
	RestartLimitReached bool
}

func (record Exit) Termination(at time.Time) guest.Termination {
	code := record.Code
	return guest.Termination{
		Reason:              record.Reason,
		ExitCode:            &code,
		Signal:              record.Signal,
		Message:             record.Message,
		At:                  at,
		Restarts:            record.Restarts,
		RestartLimitReached: record.RestartLimitReached,
	}
}

func FormatExit(record Exit) string {
	record.Message = truncateUTF8(record.Message, maximumExitMessageBytes)
	return fmt.Sprintf(
		"%s%s=%d %s=%q %s=%q %s=%q %s=%d %s=%t %s=%q",
		exitPrefix,
		exitFieldCode, record.Code,
		exitFieldGeneration, record.GenerationID,
		exitFieldReason, record.Reason,
		exitFieldSignal, record.Signal,
		exitFieldRestarts, record.Restarts,
		exitFieldLimitReached, record.RestartLimitReached,
		exitFieldMessage, record.Message,
	)
}

func ParseExit(line string) (Exit, bool) {
	_, value, found := strings.Cut(strings.TrimSpace(line), exitPrefix)
	if !found {
		return Exit{}, false
	}
	fields, ok := parseExitFields(value)
	if !ok {
		return Exit{}, false
	}
	code, err := strconv.Atoi(fields[exitFieldCode])
	if err != nil {
		return Exit{}, false
	}
	restarts, err := strconv.Atoi(fields[exitFieldRestarts])
	if err != nil || restarts < 0 {
		return Exit{}, false
	}
	limitReached, err := strconv.ParseBool(fields[exitFieldLimitReached])
	if err != nil {
		return Exit{}, false
	}
	reason := guest.TerminationReason(fields[exitFieldReason])
	generation := fields[exitFieldGeneration]
	if generation == "" || !slices.Contains(exitReasons(), reason) {
		return Exit{}, false
	}
	return Exit{
		Code:                code,
		GenerationID:        generation,
		Message:             fields[exitFieldMessage],
		Signal:              fields[exitFieldSignal],
		Reason:              reason,
		Restarts:            restarts,
		RestartLimitReached: limitReached,
	}, true
}

func parseExitFields(value string) (map[string]string, bool) {
	fields := make(map[string]string)
	for value != "" {
		key, remainder, found := strings.Cut(value, exitValueSeparator)
		if !found || key == "" || strings.Contains(key, exitFieldSeparator) {
			return nil, false
		}
		if key == exitFieldMessage {
			fields[key] = parseExitMessage(remainder)
			return fields, true
		}
		field, rest, ok := cutExitValue(remainder)
		if !ok {
			return nil, false
		}
		fields[key] = field
		value = strings.TrimPrefix(rest, exitFieldSeparator)
	}
	return fields, true
}

func cutExitValue(value string) (string, string, bool) {
	if !strings.HasPrefix(value, exitQuote) {
		field, rest, _ := strings.Cut(value, exitFieldSeparator)
		return field, rest, true
	}
	quoted, err := strconv.QuotedPrefix(value)
	if err != nil {
		return "", "", false
	}
	field, err := strconv.Unquote(quoted)
	if err != nil {
		return "", "", false
	}
	return field, value[len(quoted):], true
}

func parseExitMessage(value string) string {
	if message, err := strconv.Unquote(value); err == nil {
		return Line(message, maximumExitMessageBytes)
	}
	return Line(strings.Trim(value, exitQuote), maximumExitMessageBytes)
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

func ReadLatestExit(path string, since int64, generationID string) (Exit, bool, error) {
	data, err := readWindow(path, since, DefaultTailSize)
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

func ReadTail(path string, size int64) ([]byte, error) {
	return readWindow(path, 0, size)
}

func Size(path string) (int64, error) {
	info, err := os.Stat(path)
	if errors.Is(err, os.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return info.Size(), nil
}

func readWindow(path string, since, size int64) (data []byte, returnErr error) {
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
	if since > info.Size() {
		since = 0
	}
	offset := max(info.Size()-size, since, 0)
	if offset > 0 {
		if _, err := file.Seek(offset, io.SeekStart); err != nil {
			return nil, err
		}
	}
	return io.ReadAll(file)
}
