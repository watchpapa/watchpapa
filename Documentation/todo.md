# To do

Work that is known and not done yet. Remove an item once it is finished.

## Check after the 2026-12-08 deploy

These need a signed-in browser. The public endpoints were already checked.

- [ ] Sign in.
- [ ] Open the admin pages, and bulk disable a test reward code.
- [ ] Claim a reward code.
- [ ] Run a small import. It should move forward within a minute or two.
- [ ] Open a movie page and a show page.

## Fixes

Details are in [security/security.md](security/security.md), under "Other threats".

- [ ] Stop one large import from making everyone else wait, and limit the jobs one user can queue.
- [ ] Answer 400, not 500, to malformed input.
- [ ] Stop admins from granting an upgrade to their own account.

## Clean-up

- [ ] Apply the clean code and testing rules to the frontend. It has no test runner, so set one up first.
