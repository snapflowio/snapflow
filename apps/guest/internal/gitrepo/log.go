// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

const (
	recordSeparator = "\x00"
	fieldSeparator  = "\x1f"
	logFormat       = "--format=%H%x1f%an%x1f%ae%x1f%aI%x1f%B"
	logFields       = 5
)

type CommitInfo struct {
	Hash      string    `json:"hash" validate:"required"`
	Author    string    `json:"author" validate:"required"`
	Email     string    `json:"email" validate:"required"`
	Message   string    `json:"message" validate:"required"`
	Timestamp time.Time `json:"timestamp" validate:"required"`
} // @name GitCommitInfo

func (s *Service) Log(ctx context.Context, offset, limit int) ([]CommitInfo, error) {
	output, err := s.git(ctx, "log", "-z", logFormat, "--skip="+strconv.Itoa(offset), "--max-count="+strconv.Itoa(limit))
	if errors.Is(err, errNoCommits) {
		return []CommitInfo{}, nil
	}
	if err != nil {
		return nil, err
	}
	history := make([]CommitInfo, 0, limit)
	for record := range strings.SplitSeq(output, recordSeparator) {
		if record == "" {
			continue
		}
		commit, err := parseCommit(record)
		if err != nil {
			return nil, err
		}
		history = append(history, commit)
	}
	return history, nil
}

func parseCommit(record string) (CommitInfo, error) {
	fields := strings.SplitN(record, fieldSeparator, logFields)
	if len(fields) != logFields {
		return CommitInfo{}, fmt.Errorf("unexpected commit record %q", record)
	}
	timestamp, err := time.Parse(time.RFC3339, fields[3])
	if err != nil {
		return CommitInfo{}, fmt.Errorf("parse the date of commit %s: %w", fields[0], err)
	}
	return CommitInfo{Hash: fields[0], Author: fields[1], Email: fields[2], Timestamp: timestamp, Message: fields[4]}, nil
}
