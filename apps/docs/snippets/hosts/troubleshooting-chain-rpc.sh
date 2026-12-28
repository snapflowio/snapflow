sudo mkdir -p /etc/systemd/system/snapflow.service.d
printf '[Service]\nEnvironment=SNAPFLOW_CHAIN_RPC_URL=%s\n' 'https://base.example.com' | sudo tee /etc/systemd/system/snapflow.service.d/chain-rpc.conf
sudo systemctl daemon-reload
sudo systemctl restart snapflow
