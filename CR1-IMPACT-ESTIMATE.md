# CR-1: Duplicate Ticket Merge — Impact Estimate

## 1. Objective
Allow users to merge duplicate tickets into one original ticket. The duplicate ticket will be closed, and its comments and watchers will be transferred to the original ticket.

## 2. Expected Changes

- Add an API endpoint to merge duplicate tickets.
- Validate that both tickets belong to the same organisation.
- Prevent a ticket from being merged into itself.
- Transfer comments from the duplicate ticket to the original ticket.
- Transfer watchers from the duplicate ticket to the original ticket.
- Close the duplicate ticket after a successful merge.
- Maintain a record of the merge operation.
- Add automated tests for successful and invalid merge scenarios.

## 3. Estimated Development Effort

| Activity | Estimated Effort |
|---|---:|
| Review existing ticket flow and design | 1–2 hours |
| Add Comment, Watcher and merge audit models | 2–3 hours |
| Implement merge API and validation | 3–4 hours |
| Transfer comments and watchers safely | 2–3 hours |
| Add automated tests | 2–3 hours |
| Bug fixing and verification | 2–3 hours |
| **Total** | **12–18 hours** |

## 4. Potential Risks

- Comments or watchers may be lost during transfer.
- Tickets from different organisations could be merged accidentally.
- Concurrent merge requests may cause inconsistent data.
- Partial failures may leave tickets in an incorrect state.

## 5. Risk Mitigation

- Use database transactions for the merge operation.
- Enforce organisation-level validation.
- Add automated tests for edge cases.
- Prevent duplicate or repeated merge operations.
- Verify comments, watchers and ticket status after merging.

## 6. Dependencies and Assumptions

- Existing ticket APIs and Prisma database.
- Comments and watchers data models need to be inspected before implementation.
- Merge operation must preserve tenant isolation.
- The merge should be atomic: either all changes succeed or none are applied.
- Comment and Watcher models do not currently exist and must be introduced as part of CR-1.

## 7. Conclusion

The duplicate ticket merge feature is estimated to require approximately 9–14 hours of development and testing. Database transactions, tenant isolation and automated testing will be essential for a reliable implementation.