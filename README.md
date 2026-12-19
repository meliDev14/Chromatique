# Chromatique — Your colour, decoded.

A local-first C# ASP.NET Core colour studio for artists. This is an editable prototype, not a public hosted website.

## Start here (Windows)

1. Extract the ZIP to a folder on your computer.
2. Install the **.NET 9 SDK** if you do not already have it: https://dotnet.microsoft.com/download/dotnet/9.0
3. Double-click **Start Chromatique.cmd**. The first build can take a moment.
4. Open **http://localhost:5188** in your browser (Chrome, Edge, Firefox, etc.). Keep the command window open. Press Ctrl+C to stop the server.

Alternative command-line launch, from this project folder:

```powershell
dotnet run --project Chromatique.csproj --urls http://localhost:5188
```

For Visual Studio, open the `Chromatique.csproj` file with ASP.NET and web development installed, then run the project. The console shows the URL.

## How to use it

- **Home:** Start now opens the mixing studio.
- **Mixing studio:** Browse the wheel and lightness slider, paste a six-digit HEX code, or upload a reference image. Image analysis suggests dominant colours; click a chip or an exact point on the image. Confirm the sample, then choose a total volume in millilitres. The recipe displays colour, percentage, millilitres and proportional circles (area proportional to percentage, with a small visibility minimum). Compare the predicted mix against the target and save the recipe.
- **Palette maker:** Upload an image, choose 3–6 colours, name the palette, and download the styled PNG with HEX, RGB and CMYK. Click a colour chip to send it to the mixing studio. The default palette is a demonstration.
- **My collection:** Create an account, sign in, and save recipes or palettes. Reopen or remove any saved item. Saved palette data includes the colour codes and title, not the original image itself; this keeps uploaded photographs out of the account store.

## Technology

- **Backend:** C# with ASP.NET Core 9 minimal APIs. No extra NuGet packages are required.
- **Frontend:** HTML, CSS and vanilla JavaScript for browser controls, canvas, image preview and PNG export. Visual Studio is optional.
- **Image analysis:** A deterministic unsupervised k-means clustering algorithm in C# groups image pixels in perceptual CIELAB colour space. The browser samples up to about 21,000 image pixels; original image files are not saved. It is computational image analysis, not an external generative AI service; no API key or subscription is required. Names are heuristic and may not be standard paint names.
- **Mixing model:** The C# engine numerically optimises the simulated reflectance of five generic pigment swatches (titanium white, primary yellow, primary red, ultramarine blue and Mars black) using a simplified three-channel Kubelka–Munk-style subtractive model and CIELAB colour distance. Percentages are rounded to 0.1% and sum to 100%. Real paint does not have a universal HEX-to-pigment formula; pigment formulation, tinting strength, mixing medium, quantity, lighting and dry-down all vary. The model gives a starting-point estimate, not a guaranteed formulation, and flags colours it cannot match closely. For production-grade accuracy, collect calibrated measurements from actual paint pigments and a spectrophotometer.
- **Data store:** `App_Data/studio.json` is a small file-backed datastore automatically created after the first registration. It preserves accounts and each user's saved history between restarts. Passwords are salted and hashed by ASP.NET Core Identity's password hasher, never saved as readable plaintext. Cookie-based authentication enforces server-side ownership. Treat `App_Data` as private and back it up; do not commit it to Git. The cookie-key directory is created automatically.

## Project layout

- `Program.cs` – routing, accounts, authentication and persistent store
- `Colour.cs` – colour conversion, clustering, numerical paint mix approximation
- `SelfTest.cs` – built-in tests for parsing, mixing percentages, clustering, password hashing and persistent history isolation
- `wwwroot/index.html`, `styles.css`, `app.js` – screens and interaction
- `Chromatique.csproj` – .NET project configuration

## Run the built-in tests

```powershell
dotnet run --project Chromatique.csproj -- --self-test
```

## Later improvements / publishing

For an internet-accessible multi-user deployment, switch the local JSON store to SQLite or a hosted PostgreSQL database through Entity Framework Core, enable HTTPS and secure data-protection keys, add email verification/password reset and rate limiting, and run full security and browser testing before publishing. Deploy to a suitable ASP.NET hosting provider. No cloud hosting, production security configuration, or paid AI account has been set up in this first version.
"# Chromatique" 
