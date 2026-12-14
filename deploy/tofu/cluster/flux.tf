locals {
  flux_system_directory = "${path.module}/../../clusters/production/flux-system"
  flux_instance_yaml    = file("${local.flux_system_directory}/flux-instance.yaml")
  flux_operator_source  = yamldecode(split("\n---\n", file("${local.flux_system_directory}/flux-operator.yaml"))[0])
}

module "flux_operator_bootstrap" {
  source  = "controlplaneio-fluxcd/flux-operator-bootstrap/kubernetes"
  version = "0.10.0"

  revision = 1

  gitops_resources = {
    instance_yaml = local.flux_instance_yaml
    operator_chart = {
      version = local.flux_operator_source.spec.ref.tag
    }
  }
}
