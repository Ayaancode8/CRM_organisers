# Fest Bazaar Organizer CRM

Fest Bazaar gives event organizers a shared view of which stalls can be booked, who has reserved them, and how much money has been collected. The workspace covers 81 bookable stalls across Food Stalls, Grand Tree, City Arena, and Passage. It shows booked and unavailable stalls before an organizer starts a booking, reducing duplicate reservations and follow-up between team members.

## Organizer workflows

| View | What it does |
| --- | --- |
| **Home** | Shows stall availability, occupancy by zone, booking activity in Pakistan time, and expected, collected, and outstanding stall fees in PKR. |
| **Map** | Switch floor maps, arrange stalls and landmarks, and open a stall to make or review a booking. Search by stall label or filter by zone. |
| **Vendors** | Search by vendor, brand, stall, or phone. Edit bookings, manage vendor logos, download PDF invoices, and release canceled stalls. |
| **Pay** | Review unpaid balances, copy a reminder for each vendor, and open the booking to record payment once received. |
| **Finance & admin** | Record capital contributions and expenses, review profit and loss, disable stalls, archive an event, and export backups. Resetting the current event requires a recent archive, a CSV backup, and explicit confirmation. |

## Build a floor map

In **Map**, choose **Add floor map**, name the map, then select it in the floor map selector to open its empty plan. Creating a map leaves the current layout on screen. Drag stall types and landmarks from the layout editor onto the plan. You can also select a palette item to place it in the next free spot, then focus it and use the arrow keys to move it. Select a placed item to rename it or remove it when available. Choose **Done editing** to use the map for bookings.

While editing, drag the left or right edge of a tile to change its width, or the top or bottom edge to change its height. Drag any corner to change both at once. Move a tile by dragging its center. It follows the pointer and saves its position when released in an open area. The inspector also accepts exact **Width** and **Height** values. **Reset size** returns that tile to its default. New tiles use sizes based on the built-in plan, and existing custom tiles keep their saved footprint until resized.

Switch layouts with the selector next to the map pin. Layouts are saved in this browser. The current tab remembers its selection across reloads. The same visible stall label can appear on different maps because each placement has its own booking ID. Bookings use the existing server and appear in the vendor and payment views. Preview mode allows layout editing. Saving bookings requires the connected workspace. The built-in Fest Bazaar plan can always be selected.

On a custom layout, use **Rename map** to update its name or **Delete map** to remove it. Deleting the selected custom layout returns you to the built-in map. Existing vendor bookings and payments stay in the CRM.

## Run locally

Use Node.js 22.23.4 or newer and install the dependencies with `npm ci`.

```sh
npm run dev
```

Open `http://localhost:4321`. Without workspace PINs, the CRM opens in read-only preview mode. The preview uses the real floor layout and starts with no vendor or financial records. Floor map layouts are editable in preview mode.

To connect the CRM to your event data, copy `.env.example` to `.env` and set separate four-digit values for `FEST_BAZAAR_OPERATOR_PIN` and `FEST_BAZAAR_ADMIN_PIN`. Start the existing backend in a second terminal with `MONGO_URI` in its environment. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` there if you use vendor logos.

```sh
npm run server
```

Astro proxies `/api` to `http://127.0.0.1:3000` during development. Set `FEST_BAZAAR_API_ORIGIN` in Astro's process environment if the backend uses another address. The operator PIN opens the main workspace. The admin PIN also opens the Finance & admin view.

## Build and serve

```sh
npm run check
npm run build
npm run server
```

The build writes the static Astro interface to `public/`, which Express already serves at `http://localhost:3000`. `npm start` builds the interface and starts Express in one command. Set the workspace PINs before building. Keep MongoDB and Cloudinary credentials in the backend's process environment.

Astro renders the pages and the adapted shadcn/ui controls at build time. The interface uses a small browser script in `src/app.js` for navigation, API calls, and form interactions. The PDF library loads when an organizer downloads an invoice. See the [Astro configuration reference](https://docs.astro.build/en/reference/configuration-reference/) for static output settings.

## Deployment boundaries

The workspace PINs gate the browser interface and are visible in the built HTML. Protect the site and `/api` with deployment-level authentication before exposing organizer or vendor data. The existing API checks for an already-booked stall. A unique MongoDB index on `bookings.stall` is required to enforce that rule across simultaneous submissions. See the [MongoDB unique index documentation](https://www.mongodb.com/docs/manual/core/index-unique/).
