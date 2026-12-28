// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import (
	"context"
	"strings"
)

const (
	authorNameVariable     = "GIT_AUTHOR_NAME="
	authorEmailVariable    = "GIT_AUTHOR_EMAIL="
	committerNameVariable  = "GIT_COMMITTER_NAME="
	committerEmailVariable = "GIT_COMMITTER_EMAIL="
)

type CommitOptions struct {
	Message    string
	Author     string
	Email      string
	AllowEmpty bool
}

func (s *Service) Add(ctx context.Context, files []string) error {
	_, err := s.git(ctx, append([]string{"--literal-pathspecs", "add", argumentSeparator}, files...)...)
	return err
}

func (s *Service) Commit(ctx context.Context, options CommitOptions) (string, error) {
	arguments := []string{"commit", quietFlag, "--no-gpg-sign", "--cleanup=verbatim", "--message=" + options.Message}
	if options.AllowEmpty {
		arguments = append(arguments, "--allow-empty")
	}
	if _, err := run(ctx, command{
		directory: s.WorkDir,
		environment: []string{
			authorNameVariable + options.Author, authorEmailVariable + options.Email,
			committerNameVariable + options.Author, committerEmailVariable + options.Email,
		},
		arguments: arguments,
	}); err != nil {
		return "", err
	}
	hash, err := s.git(ctx, "rev-parse", "HEAD")
	return strings.TrimSpace(hash), err
}
