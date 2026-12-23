# LeafGuard frontend

The React/Vite app combines the LeafGuard field-management and satellite screens with the existing live analysis dashboard.

## Run locally

```sh
npm ci
npm run dev
```

The dashboard calls the API at `http://127.0.0.1:8000` by default. Set `VITE_API_BASE` to override it.

## Login and inspectors

Sign in with an account created in the PostgreSQL backend. Initialize the
first administrator using the instructions in the root README. Administrators
can create inspectors, assign fields, and reset passwords from **Inspectors**.
The browser stores the session token in session storage.

## Field workflow

- **Field overview** lists saved fields and is the landing page after sign-in.
- Admins can see recorded field creators and filter by inspector. Fields
  without a recent clear image show a freshness warning.
- **Create field** accepts map drawing or typed coordinates, then saves the field and opens its satellite view.
- **Satellite analysis** shows analysis controls and indices for the selected field. Use **Edit field** to update its boundary or planting date.
- Saved satellite history is restored when a field is reopened. Updates reuse
  previous passes and process newer dates. The dashboard warns when the latest
  clear image is over five days old or no clear analysis has been saved.
- Confirmations protect field deletion, edit saves, and discarding unsaved changes.

The sidebar fills the page height on desktop satellite-analysis and field-creation views. It switches to a collapsible menu on narrow screens.

## Source layout

- `src/app` contains the application shell and shared state.
- `src/pages` groups each screen and its page-specific components.
- `src/components` contains reusable interface and map components, including the sidebar at `components/layout/NavigationSidebar.jsx`.
- `src/constants`, `src/services`, `src/utils`, and `src/styles` hold shared configuration, API calls, helpers, and styles.

React components use `.jsx`; plain JavaScript modules such as utilities and constants use `.js`. Keeping both extensions is standard and intentional.

## Field data

Field boundaries and planting dates are stored in PostgreSQL through the API.
Field access is checked by the backend.

Satellite analysis, pass history, cloud and anomaly overlays, index layers,
and optional Ralstonia/IoT results use the backend API. Saved dashboard history
is stored in PostgreSQL under `sentinel2_image.details.dashboard_result`.
