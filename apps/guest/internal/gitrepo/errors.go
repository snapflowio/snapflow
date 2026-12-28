// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import (
	"errors"
	"fmt"
	"strings"
)

var (
	ErrUnauthorized = errors.New("the Git server asked for credentials or refused them")
	ErrForbidden    = errors.New("the Git server denied access")
	ErrNotFound     = errors.New("not found")
	ErrConflict     = errors.New("conflicts with the state of the repository")
	ErrInvalidName  = errors.New("not a valid name")
	ErrUnreachable  = errors.New("the repository cannot be reached")
	ErrOutOfMemory  = errors.New("killed, most likely because the sandbox ran out of memory")

	errNoCommits = fmt.Errorf("the branch has no commits yet: %w", ErrNotFound)
)

type failurePattern struct {
	fragment string
	cause    error
}

func failurePatterns() []failurePattern {
	return []failurePattern{
		{fragment: "Authentication failed", cause: ErrUnauthorized},
		{fragment: "could not read Username", cause: ErrUnauthorized},
		{fragment: "could not read Password", cause: ErrUnauthorized},
		{fragment: "returned error: 401", cause: ErrUnauthorized},
		{fragment: "returned error: 403", cause: ErrForbidden},
		{fragment: "returned error: 404", cause: ErrNotFound},
		{fragment: "Repository not found", cause: ErrNotFound},
		{fragment: "does not appear to be a git repository", cause: ErrNotFound},
		{fragment: "not a git repository", cause: ErrNotFound},
		{fragment: "cannot change to", cause: ErrNotFound},
		{fragment: "not found in upstream", cause: ErrNotFound},
		{fragment: "couldn't find remote ref", cause: ErrNotFound},
		{fragment: "invalid reference", cause: ErrNotFound},
		{fragment: "reference is not a tree", cause: ErrNotFound},
		{fragment: "unable to read tree", cause: ErrNotFound},
		{fragment: "did not match any file", cause: ErrNotFound},
		{fragment: "' not found", cause: ErrNotFound},
		{fragment: "does not have any commits yet", cause: errNoCommits},
		{fragment: "already exists", cause: ErrConflict},
		{fragment: "used by worktree", cause: ErrConflict},
		{fragment: "[rejected]", cause: ErrConflict},
		{fragment: "Not possible to fast-forward", cause: ErrConflict},
		{fragment: "would be overwritten", cause: ErrConflict},
		{fragment: "no tracking information", cause: ErrConflict},
		{fragment: "src refspec", cause: ErrConflict},
		{fragment: "ignored by one of your .gitignore files", cause: ErrConflict},
		{fragment: "nothing to commit", cause: ErrConflict},
		{fragment: "nothing added to commit", cause: ErrConflict},
		{fragment: "no changes added to commit", cause: ErrConflict},
		{fragment: "unable to access", cause: ErrUnreachable},
		{fragment: "transport '", cause: ErrUnreachable},
		{fragment: "' does not exist", cause: ErrUnreachable},
		{fragment: "is not a valid branch name", cause: ErrInvalidName},
	}
}

type commandError struct {
	message string
	cause   error
}

func (e *commandError) Error() string {
	return e.message
}

func (e *commandError) Unwrap() error {
	return e.cause
}

func causeOf(output string, fallback error) error {
	for _, pattern := range failurePatterns() {
		if strings.Contains(output, pattern.fragment) {
			return pattern.cause
		}
	}
	return fallback
}
