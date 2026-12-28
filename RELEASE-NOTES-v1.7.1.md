# Celebration Suite 1.7.1 — Serpentine tables

In **Floor Plan → Tables & Seating**, choose **Serpentine Table – 84 in** for a single curved table, or **Serpentine Ring – 4 × 84 in** to place four tables in a circle. Drag the ring preset to choose its center. Each piece can be moved, rotated, labeled and seated independently.

The 84-inch measurement runs straight between the two outer tips. Each section turns 90 degrees and has a 30-inch tabletop depth. Four standard sections make a circle about 119 inches across, with a 59-inch opening. Five chairs per section follow the outer edge by default. You can change the capacity or hide the chairs.

The standalone floor planner, event workspace and client portal use the same geometry. Old 60 × 30 inch serpentine presets load at the new size while retaining their center, rotation, seat assignments, custom labels and chair settings. Check clearance around those tables before printing. Other saved dimensions are retained. Saving the layout stores the updated table type.

The standalone room controls wrap on small screens. The room can scroll independently for precise placement.

No database migration is required. The service worker uses cache v171.

## Regression checks

Run `node --test tests/*.test.mjs` to check the ring seams, table conversion, distinct table records, editor integration and other application workflows.
