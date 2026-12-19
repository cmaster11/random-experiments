# Public content only

This repo is public. A push is public for good: a later commit or a deletion does not take it back.

Never commit:

- credentials: passwords, tokens, private keys or `.env` files;
- confidential data;
- personal data, such as names, email addresses, phone numbers or locations;
- information about other projects, hosts or infrastructure, such as a project name, a host name,
  an IP address or a local path.

This covers code, comments, docs, test data, images and their metadata, and commit messages.

Before each commit, read the full staged diff with `git diff --cached` and check it against this
list. Gitleaks finds only known credential formats, so it does not replace this check.
