# Security policy

## Reporting a vulnerability

Please report security issues privately, not in a public issue or pull request.

Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose
**Report a vulnerability** (a private security advisory visible only to the repository owner).
Include the affected route or module, the steps to reproduce, and what an attacker could gain.

You will get an acknowledgement as soon as the report is read. Please give the owner a reasonable
time to fix the issue before disclosing it.

## Scope

The code on the `main` branch. Branch isolation (Row Level Security), authentication, the public
lookup page and the parent portal are the most sensitive areas; see
[`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md) for the review already done.
