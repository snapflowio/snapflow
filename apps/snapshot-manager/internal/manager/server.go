// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package manager

import (
	"context"
	"log/slog"
)

type Server struct {
	components componentSet
}

func New(config Config, logger *slog.Logger, version string) (*Server, error) {
	components, err := assemble(config, logger, version)
	if err != nil {
		return nil, err
	}
	return &Server{components: components}, nil
}

func (server *Server) Run(ctx context.Context) error {
	return supervise(ctx, server.components)
}
