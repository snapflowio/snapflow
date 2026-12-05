// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import "github.com/go-git/go-git/v5"

func (s *Service) Commit(message string, options *git.CommitOptions) (string, error) {
	repo, err := git.PlainOpen(s.WorkDir)
	if err != nil {
		return "", err
	}

	w, err := repo.Worktree()
	if err != nil {
		return "", err
	}

	commit, err := w.Commit(message, options)
	if err != nil {
		return "", err
	}

	return commit.String(), s.handOver()
}
