# Celebration Suite 1.11.0

## Inventory and inspiration

- Master Inventory separates the catalog from the editor. Add or edit an item in a dialog and use the search, category, date and page controls to find stock.
- Choose **Add from inventory** on an event board. Any active item is eligible, including items with no photo or no stock. Use **Manage inventory links** to attach an existing idea, adjust a quantity, change the item or unlink it.
- New links are visual by default. **Reserve when approved** holds the requested quantity once the card is approved. On an already approved card, saving the checked box places the hold immediately. A failed stock check rolls back the card change.
- Clearing the box, unlinking, removing the card or reversing approval releases that card’s hold. Check packing and checkout records before reducing stock already in use. Manual and floor plan quantities remain separate.
- Previously confirmed board holds keep their existing allocation. A replacement link starts with automatic reservation off.

## Shared navigation

Existing headers use common spacing, typography and action styling. Account and product pages identify Celebration Suite and Sage & Celebration Ltd. Client pages keep their business branding. Guest invitations keep the full design canvas. The common footer stays off printed materials.

## Deployment

Apply `supabase/migrations/0036_OPTIONAL_BOARD_RESERVATIONS.sql` before deploying the functions and static assets together. It adds the preference on inspiration cards and tracks the board portion of each reservation. The service worker cache is `celebration-suite-v1110`. Use `tests/board-reservations.sql` on a disposable migrated database. The fixture uses temporary tables and rolls back. Run the Node tests and Playwright checks, including `tests/e2e/site-frame.spec.mjs`.
