# Deploy to Railway

This is a static site (`index.html` at the repo root, no build step, no
`start` script), so Railway serves it directly from its edge — no container
and no server process to run. No environment variables are needed.

## Option 1 — Dashboard (recommended)

1. Go to [railway.com/new](https://railway.com/new) and select **Website**.
2. Choose the GitHub repository `wattanar/asset-preview`.
   - The repo is private, so grant Railway's GitHub app access to it when prompted.
3. Railway builds with Railpack, publishes to the edge, and provisions an
   HTTPS domain (`*.up.railway.app`) automatically.

Every push to `main` redeploys automatically.

## Option 2 — CLI

```sh
npm install -g @railway/cli
railway login
cd /path/to/asset-preview
railway up --website
```

The CLI creates a Website service if none is linked and prints the live
`*.up.railway.app` URL.

## Verify

Open the generated URL and confirm:

- The blue pixel car sample loads on first visit.
- Dragging a `.glb` file into the viewport previews it.
- `?model=https://…/model.glb` deep links work.

## Troubleshooting

- **Railway tries to run a server instead of serving static files:**
  In the Website's **Settings**, set Website type to **Static site** and
  Output directory to `.` (repo root).
- **404 on subpaths:** not expected — there is no client-side routing, so
  no Fallback file is needed.
- **Sample model fails to load:** check the deployment logs for
  `examples/blue_pixel_car.glb`; the file must be present in the repo root
  layout (it is committed).
