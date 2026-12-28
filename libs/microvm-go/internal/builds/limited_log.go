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

package builds

import (
	"errors"
	"fmt"
	"io"
	"maps"
	"strings"

	"github.com/snapflowio/microvm-go"
)

const (
	buildLogBudgetBytes   = 8 << 20
	buildLogOmittedNotice = "\n[snapflow] %d bytes of build output omitted\n"
	liveLogTailBytes      = 256 << 10
	minimumSecretLineSize = 8
)

type limitedLog struct {
	sink      io.Writer
	remaining int
	omitted   int64
	tail      []byte
}

func (log *limitedLog) Write(data []byte) (int, error) {
	shipped := min(len(data), log.remaining)
	if shipped > 0 {
		log.remaining -= shipped
		if _, err := log.sink.Write(data[:shipped]); err != nil {
			return 0, err
		}
	}
	if dropped := data[shipped:]; len(dropped) > 0 {
		log.omitted += int64(len(dropped))
		log.tail = append(log.tail, dropped...)
		log.tail = log.tail[max(0, len(log.tail)-liveLogTailBytes):]
	}
	return len(data), nil
}

func (log *limitedLog) finish() error {
	omitted, tail := log.omitted-int64(len(log.tail)), log.tail
	log.remaining, log.omitted, log.tail = buildLogBudgetBytes, 0, nil
	if len(tail) == 0 {
		return nil
	}
	var noticeErr error
	if omitted > 0 {
		_, noticeErr = fmt.Fprintf(log.sink, buildLogOmittedNotice, omitted)
	}
	_, tailErr := log.sink.Write(tail)
	return errors.Join(noticeErr, tailErr)
}

type liveLog struct {
	*microvm.Redactor
	limit *limitedLog
}

func newLiveLog(request microvm.BuildRequest) liveLog {
	sink := request.Log
	if sink == nil {
		sink = io.Discard
	}
	limit := &limitedLog{sink: sink, remaining: buildLogBudgetBytes}
	return liveLog{Redactor: microvm.NewRedactor(limit, sensitiveValues(request)), limit: limit}
}

func (log liveLog) finish() error {
	return errors.Join(log.Flush(), log.limit.finish())
}

func sensitiveValues(request microvm.BuildRequest) map[string]string {
	values := make(map[string]string)
	maps.Copy(values, request.Definition.Arguments)
	maps.Copy(values, request.Definition.Secrets)
	if git := request.Source.Git; git != nil {
		if basic := git.Authentication; basic != nil {
			values[gitCredentialSecret] = basic.Password
			values[gitHeaderSecret] = basicCredential(*basic)
		}
	}
	for name, value := range maps.Clone(values) {
		lines := strings.Split(value, "\n")
		if len(lines) == 1 {
			continue
		}
		for index, line := range lines {
			if line = strings.TrimSpace(line); len(line) >= minimumSecretLineSize {
				values[fmt.Sprintf("%s:%d", name, index)] = line
			}
		}
	}
	return values
}

func redactText(text string, values map[string]string) (string, error) {
	var cleaned strings.Builder
	redactor := microvm.NewRedactor(&cleaned, values)
	_, err := io.WriteString(redactor, text)
	if err := errors.Join(err, redactor.Flush()); err != nil {
		return "", err
	}
	return cleaned.String(), nil
}
