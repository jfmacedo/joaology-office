# Repository boundaries

This repository is intended to be public. Anything committed should be treated as permanently visible, even if it is deleted later.

## What belongs where

| Public repository | Private runtime directory |
|---|---|
| Source code and tests | SQLite database |
| Documentation | Imported documents and generated reports |
| Original or redistributable assets, with licence details | Conversations and agent memories |
| Synthetic fixtures and demo data | Logs, backups and exports |
| `.env.example` with placeholders | Private configuration |

Credentials and encryption keys belong in neither. The key is in the macOS Keychain, and the recovery key only with the owner. `office-keys.json` holds the data key in encrypted form and stays beside the database.

## Private runtime directory

- It must be outside the source tree. The default is `~/Library/Application Support/joaology-office`, with the database in its folder `database`.
- `OFFICE_DATA_DIR` in [`.env.example`](../../.env.example) shows the setting for changing it.
- The backend refuses a location inside the source tree, also through a link, and lets only the owner's account read the database and the encrypted copies it keeps before an upgrade.
- Demo data must use a separate directory from real data.

## Synthetic data

Rules for test and demo data are in [`tests/fixtures`](../../tests/fixtures/README.md). Real personal data is never used in development or tests, including anonymised versions of it.

## Ignore rules

[`.gitignore`](../../.gitignore) covers common secrets, databases, private folders, logs and build output. It is only a safety net: it doesn't affect tracked files, can be overridden with `git add -f` and can't detect secrets inside ordinary files.

## Secret scanning

The [CI workflow](../../.github/workflows/ci.yml) scans the full Git history with Gitleaks on pull requests and on pushes to `main`. By then the content is already on GitHub, so the review below is still essential.

`npm run check-secrets` scans what is staged before it is committed (SEC10). It needs Gitleaks 8.30.1, and never downloads or installs it. Without it, nothing is checked and the command fails. For an Intel Mac, once:

```sh
mkdir -p ~/Tools/gitleaks && cd ~/Tools/gitleaks
curl -fLO https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_darwin_x64.tar.gz
curl -fLO https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_checksums.txt
shasum -a 256 --check --ignore-missing gitleaks_8.30.1_checksums.txt && tar -xzf gitleaks_8.30.1_darwin_x64.tar.gz gitleaks
```

Then, after `git add`: `GITLEAKS=~/Tools/gitleaks/gitleaks npm run check-secrets`. The variable isn't needed if `gitleaks` is in the `PATH`.

## Before each commit

1. Stage files by name rather than with `git add .`.
2. Read `git status` and `git diff --cached`.
3. Run `npm run check-secrets`.
4. Look for credentials, personal data and private paths, including in screenshots.
5. Confirm that new assets have a licence permitting redistribution.

If a real secret is pushed, revoke it first, then clean up. Deleting the file is not enough.
