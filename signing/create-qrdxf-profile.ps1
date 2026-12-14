# Creates the qrdxf Public Trust certificate profile after identity validation is Completed.
# Usage: $env:IDENTITY_VALIDATION_ID = '<guid>'; .\signing\create-qrdxf-profile.ps1
param(
  [Parameter(Mandatory = $false)]
  [string]$IdentityValidationId = $env:IDENTITY_VALIDATION_ID
)

if (-not $IdentityValidationId) {
  Write-Error 'Set IDENTITY_VALIDATION_ID (portal: DesignlySigning > Identity validations > Completed > Identity validation Id)'
  exit 1
}

az artifact-signing certificate-profile create `
  -g DesignlyDevOps `
  --account-name DesignlySigning `
  -n qrdxfpub `
  --profile-type PublicTrust `
  --identity-validation-id $IdentityValidationId

az artifact-signing certificate-profile show `
  -g DesignlyDevOps `
  --account-name DesignlySigning `
  -n qrdxfpub `
  -o table