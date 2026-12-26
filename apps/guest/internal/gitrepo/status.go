// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import (
	"context"
	"fmt"
	"strings"
)

const (
	branchHeader     = "# branch.head "
	trackingHeader   = "# branch.ab "
	trackingFormat   = "+%d -%d"
	headerRecord     = '#'
	changedRecord    = '1'
	renamedRecord    = '2'
	unmergedRecord   = 'u'
	untrackedRecord  = '?'
	changedFields    = 9
	renamedFields    = 10
	unmergedFields   = 11
	untrackedFields  = 2
	detachedHead     = "(detached)"
	detachedHeadName = "HEAD"
)

type RepositoryStatus struct {
	CurrentBranch   string        `json:"currentBranch" validate:"required"`
	Files           []*FileStatus `json:"fileStatus" validate:"required"`
	BranchPublished bool          `json:"branchPublished"`
	Ahead           int           `json:"ahead"`
	Behind          int           `json:"behind"`
} // @name GitStatus

type FileStatus struct {
	Name     string `json:"name" validate:"required"`
	Extra    string `json:"extra" validate:"required"`
	Staging  Status `json:"staging" validate:"required"`
	Worktree Status `json:"worktree" validate:"required"`
} // @name FileStatus

type Status string // @name Status

const (
	Unmodified         Status = "unmodified"
	Untracked          Status = "untracked"
	Modified           Status = "modified"
	Added              Status = "added"
	Deleted            Status = "deleted"
	Renamed            Status = "renamed"
	Copied             Status = "copied"
	UpdatedButUnmerged Status = "updated_but_unmerged"
)

func statusOf(code byte) Status {
	switch code {
	case 'M', 'T':
		return Modified
	case 'A':
		return Added
	case 'D':
		return Deleted
	case 'R':
		return Renamed
	case 'C':
		return Copied
	case 'U':
		return UpdatedButUnmerged
	default:
		return Unmodified
	}
}

func fieldCount(record byte) int {
	switch record {
	case changedRecord:
		return changedFields
	case renamedRecord:
		return renamedFields
	case unmergedRecord:
		return unmergedFields
	case untrackedRecord:
		return untrackedFields
	default:
		return 0
	}
}

func (s *Service) Status(ctx context.Context) (*RepositoryStatus, error) {
	output, err := s.git(ctx, "status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all")
	if err != nil {
		return nil, err
	}
	status := &RepositoryStatus{Files: []*FileStatus{}}
	records := strings.Split(strings.TrimSuffix(output, recordSeparator), recordSeparator)
	for index := 0; index < len(records); index++ {
		record := records[index]
		if strings.HasPrefix(record, string(headerRecord)) {
			if err := status.readHeader(record); err != nil {
				return nil, err
			}
			continue
		}
		file, err := parseFile(record)
		if err != nil {
			return nil, err
		}
		if record[0] == renamedRecord && index+1 < len(records) {
			index++
			file.Extra = records[index]
		}
		status.Files = append(status.Files, file)
	}
	return status, nil
}

func (r *RepositoryStatus) readHeader(record string) error {
	if branch, ok := strings.CutPrefix(record, branchHeader); ok {
		r.CurrentBranch = branch
		if branch == detachedHead {
			r.CurrentBranch = detachedHeadName
		}
		return nil
	}
	tracking, ok := strings.CutPrefix(record, trackingHeader)
	if !ok {
		return nil
	}
	if _, err := fmt.Sscanf(tracking, trackingFormat, &r.Ahead, &r.Behind); err != nil {
		return fmt.Errorf("parse the tracking state %q: %w", tracking, err)
	}
	r.BranchPublished = true
	return nil
}

func parseFile(record string) (*FileStatus, error) {
	if record == "" {
		return nil, fmt.Errorf("unexpected empty status record")
	}
	count := fieldCount(record[0])
	fields := strings.SplitN(record, " ", count)
	if count == 0 || len(fields) != count {
		return nil, fmt.Errorf("unexpected status record %q", record)
	}
	name := fields[count-1]
	if record[0] == untrackedRecord {
		return &FileStatus{Name: name, Staging: Untracked, Worktree: Untracked}, nil
	}
	codes := fields[1]
	return &FileStatus{Name: name, Staging: statusOf(codes[0]), Worktree: statusOf(codes[1])}, nil
}
