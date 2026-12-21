# LeafGuard frontend

The React/Vite app combines the LeafGuard field-management and satellite screens with the existing live analysis dashboard.

## Run locally

```sh
npm ci
npm run dev
```

The dashboard calls the API at `http://127.0.0.1:8000` by default. Set `VITE_API_BASE` to override it.

## Demo login

The app starts at a static demo login:

- Email: `dan@dan.com`
- Password: `123`

Successful sign-in and sign-out both require confirmation. This frontend-only gate is for demonstration and is not production authentication.

## Field workflow

- **Field overview** lists saved fields and is the landing page after sign-in.
- **Create field** accepts map drawing or typed coordinates, then saves the field and opens its satellite view.
- **Satellite analysis** shows analysis controls and indices for the selected field. Use **Edit field** to update its boundary or planting date.
- Confirmations protect field deletion, edit saves, and discarding unsaved changes.

The sidebar fills the page height on desktop satellite-analysis and field-creation views. It switches to a compact navigation layout on narrow screens.

## Source layout

- `src/app` contains the application shell and shared state.
- `src/pages` groups each screen and its page-specific components.
- `src/components` contains reusable interface and map components, including the sidebar at `components/layout/Sidebar.jsx`.
- `src/constants`, `src/services`, `src/utils`, and `src/styles` hold shared configuration, API calls, helpers, and styles.

React components use `.jsx`; plain JavaScript modules such as utilities and constants use `.js`. Keeping both extensions is standard and intentional.

## Field data

Saved field boundaries and planting dates are stored in the browser under `leafguard.fields`. Login state is stored locally under `leafguard.session`. Existing field records saved by the static prototype (`coords` in latitude/longitude order) are normalized when loaded.

Satellite analysis, pass history, cloud and anomaly overlays, index layers, and optional Ralstonia/IoT results continue to use the backend API.
