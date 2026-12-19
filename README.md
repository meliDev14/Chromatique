# Chromatique — Your colour, decoded.

Chromatique is now a Vercel-ready colour studio. The existing HTML/CSS design and
paint-mixing, image palette, PNG export and saved-collection features are retained.
JavaScript replaces the ASP.NET Core server. The colour engine runs in the browser;
no images, colour pixels, .NET runtime, Docker, or external hosting are required.

## Deploy on Vercel (no additional service required)

From this project folder in Command Prompt:

```cmd
git add .
git commit -m "Make Chromatique Vercel-ready"
git push origin main
```

In Vercel, import or select the same GitHub repository and deploy its main branch.
The included `vercel.json` selects the Other framework, uses `wwwroot` as the
static output directory, installs the optional cloud storage dependency, and skips
the static build. Root Directory should be the repository root (or the folder
containing `vercel.json`, `package.json` and `wwwroot`).
If an older Vercel project used custom build/root/output settings, reset them
or set Framework Preset = Other, Root Directory = repository root,
Build Command = empty, Output Directory = wwwroot.
Do not point Root Directory at wwwroot: the optional API function lives at the
repository root. Vercel automatically serves it under /api/studio.

By default everything needed for the colour tools and local collection works
immediately. Recipes and palettes remain in the current browser's local storage,
not in a cloud account. The header displays "This device" and the collection page
explains the storage scope. Browser storage is not shared across devices and can
be cleared; export important palettes as PNG.

## Optional: enable real cloud accounts (still Vercel-only)

For sign-in and collections across browsers/devices, enable Vercel's own private
Blob storage; Render, a separate server or a separately hosted database is not
needed.

1. In the Vercel dashboard, open Storage, create a **Private Blob** store, and
   connect it to this project and the required environment (Production / Preview).
   Vercel supplies BLOB_READ_WRITE_TOKEN automatically.
2. In Project Settings > Environment Variables, add CHROMATIQUE_SESSION_SECRET,
   a secret of at least 32 unpredictable characters. To generate one in CMD:

   ```cmd
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Paste the output into Vercel, not GitHub. Never commit secrets or Blob tokens.
3. Redeploy the project. The header will show Sign in, and account registration,
   private history, and login will use the Vercel serverless function.

Cloud mode stores salted scrypt password hashes and account-specific swatches
in private Vercel Blob objects. Session cookies are signed, HttpOnly, Secure on
Vercel, and SameSite=Strict. Images are never uploaded. The collection is capped
at 100 items per account. The previous local device collection is separate;
old C# JSON accounts and local swatches are not automatically migrated.
Cloud mode is a prototype: add email verification, password recovery,
rate limiting (e.g. Vercel Firewall), abuse monitoring, and security testing
before inviting the general public. Blob usage is subject to Vercel plan limits.

## Run locally

Install Node.js 22 or later if needed. Double-click Start Chromatique.cmd, or
from the project folder run:

```cmd
npm start
```

Open http://localhost:5188 in your browser. In local preview, no dependency
installation or cloud environment variables are necessary. Use Ctrl+C to stop.
Run the tests using `npm test`. A simulated Blob store tests the cloud account
workflow without exposing credentials or creating real cloud data.

## Technology and paint model

- Browser: HTML, CSS, canvas, vanilla JavaScript and local storage.
- Colour calculations: `wwwroot/colour-engine.js`, a JavaScript port of the
  original C# perceptual CIELAB clustering and five-pigment simulated mixing model.
- Palette extraction: deterministic k-means over sampled, opaque image pixels.
  PNG export includes HEX, RGB and CMYK values.
- Mixing: approximate pigment volume percentages, predicted shade and colour
  difference. The simplified subtractive reflectance model cannot guarantee
  a real paint match; always mix a small test sample and compare after drying.
- Optional cloud: `api/studio.mjs` and private Blob storage, no external backend.
- The original C# files are retained for reference and are not deployed or used
  by the new Vercel version. App_Data, build output and environment files are
  excluded from Git/deployment.

Testing: local JavaScript unit/integration tests check the colour engine,
browser collection persistence, validation, cloud registration/login,
password hashing and per-user collection isolation. Live Vercel deployment and
a real Blob connection must still be verified on your own Vercel project.
