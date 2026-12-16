# Azure Artifact Signing

Shared Designly signing (all apps); qrdxf uses profile `qrdxfpub`.

## Azure resources

| Resource | Value |
|----------|--------|
| Subscription | `99b9e4d5-2eb9-4fd5-8fa6-80353586a8f9` |
| Resource group | **`DesignlyDevOps`** (East US) |
| Artifact Signing account | **`DesignlySigning`** |
| Endpoint | **`https://eus.codesigning.azure.net/`** |
| qrdxf certificate profile | `qrdxfpub` (create after identity **Completed**) |

App registration: **qrdxf-artifact-signing** (credentials in Infisical; see `.env.trustedsigning.example`).

## Create `qrdxfpub` (after identity validation is Completed)

1. Portal → [DesignlySigning → Identity validations](https://portal.azure.com/#resource/subscriptions/99b9e4d5-2eb9-4fd5-8fa6-80353586a8f9/resourceGroups/DesignlyDevOps/providers/Microsoft.CodeSigning/codesigningaccounts/DesignlySigning/identityvalidations) → open the **Completed** individual validation → copy **Identity validation Id**.

2. Run:

```powershell
$env:IDENTITY_VALIDATION_ID = "<paste-guid-here>"
.\signing\create-qrdxf-profile.ps1
```

Or:

```powershell
az artifact-signing certificate-profile create -g DesignlyDevOps --account-name DesignlySigning -n qrdxfpub --profile-type PublicTrust --identity-validation-id "<guid>"
```

`signing/metadata.json` is already aligned with **DesignlySigning** / **eus** endpoint / **qrdxfpub**.

## Signed builds

```powershell
infisical login
npm install
npm run make
```

`npm run make` and `npm run publish` then scan the installer with MetaDefender Cloud. The API key is `META_DEF_API_KEY` in Infisical (see `.env.example`). The build stops if the verdict is not clean, and prints a report link.

Secret names and path variables: `.env.example`. Debug: `DEBUG=electron-windows-sign`.