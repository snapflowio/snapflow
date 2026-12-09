// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"log/slog"
	"net"

	"github.com/snapflowio/edge/internal/admit"
	"github.com/snapflowio/edge/internal/proxy"
)

type admissionListener struct {
	net.Listener
	admission admitter
	routes    proxy.Routes
	logger    *slog.Logger
}

func newAdmissionListener(
	listener net.Listener,
	admissionController admitter,
	routes proxy.Routes,
	logger *slog.Logger,
) net.Listener {
	return &admissionListener{
		Listener:  listener,
		admission: admissionController,
		routes:    routes,
		logger:    logger,
	}
}

func (admitting *admissionListener) Accept() (net.Conn, error) {
	for {
		connection, err := admitting.Listener.Accept()
		if err != nil {
			return nil, err
		}
		source, valid := proxy.SourceAddress(connection.RemoteAddr())
		if !valid {
			proxy.CloseAndLog(admitting.logger, "HTTP connection without a valid source", connection)
			continue
		}
		permit, result := admitting.admission.AdmitHTTPConnection(
			source.Addr(),
			admitting.routes.Load().TrustsHTTPProxy(source.Addr()),
		)
		if result == admit.ResultAllowed {
			return &admittedConnection{
				Conn:   connection,
				permit: permit,
			}, nil
		}
		proxy.CloseAndLog(admitting.logger, "admission-rejected HTTP connection", connection)
	}
}

type admittedConnection struct {
	net.Conn
	permit *admit.Permit
}

func (connection *admittedConnection) Close() error {
	err := connection.Conn.Close()
	connection.permit.Release()
	return err
}

func (connection *admittedConnection) NetConn() net.Conn {
	return connection.Conn
}
