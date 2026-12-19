using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.DataProtection;

if (args.Contains("--self-test")) { SelfTest.Run(); return; }
var builder = WebApplication.CreateBuilder(args);
var dataDir = Path.Combine(builder.Environment.ContentRootPath, "App_Data");
Directory.CreateDirectory(dataDir);
var keyDir = Path.Combine(dataDir, "keys"); Directory.CreateDirectory(keyDir);
builder.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(keyDir)).SetApplicationName("Chromatique");
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o => {
    o.Cookie.Name = "Chromatique.Session"; o.Cookie.HttpOnly = true; o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest; o.SlidingExpiration = true;
    o.ExpireTimeSpan = TimeSpan.FromDays(14);
    o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
});
builder.Services.AddAuthorization();
builder.Services.AddSingleton(new StudioStore(Path.Combine(dataDir, "studio.json")));
builder.Services.AddSingleton<PasswordHasher<Account>>();
var app = builder.Build();
app.UseDefaultFiles(); app.UseStaticFiles(); app.UseAuthentication(); app.UseAuthorization();
app.MapGet("/api/me", (ClaimsPrincipal user) => Results.Ok(new { name = user.Identity?.IsAuthenticated == true ? user.Identity.Name : null }));
app.MapPost("/api/register", async (Credentials input, StudioStore store, PasswordHasher<Account> hasher, HttpContext ctx) => {
    var email = (input.Email ?? "").Trim().ToLowerInvariant(); var name = (input.Name ?? "").Trim(); var password = input.Password ?? "";
    if (name.Length is < 2 or > 80 || email.Length > 254 || !System.Net.Mail.MailAddress.TryCreate(email, out _) || password.Length is < 8 or > 128)
        return Results.BadRequest(new { error = "Use a name, valid email and password of 8–128 characters." });
    var account = new Account(Guid.NewGuid().ToString("N"), name, email, "");
    account = account with { PasswordHash = hasher.HashPassword(account, password) };
    if (!store.CreateAccount(account)) return Results.Conflict(new { error = "That email is already registered." });
    await SignIn(ctx, account); return Results.Ok(new { name });
});
app.MapPost("/api/login", async (Credentials input, StudioStore store, PasswordHasher<Account> hasher, HttpContext ctx) => {
    var account = store.FindAccount((input.Email ?? "").Trim().ToLowerInvariant());
    if (account is null || (input.Password?.Length ?? 0) > 128 || hasher.VerifyHashedPassword(account, account.PasswordHash, input.Password ?? "") == PasswordVerificationResult.Failed)
        return Results.BadRequest(new { error = "Incorrect email or password." });
    await SignIn(ctx, account); return Results.Ok(new { name = account.Name });
});
app.MapPost("/api/logout", async (HttpContext ctx) => { await ctx.SignOutAsync(); return Results.Ok(); });
app.MapPost("/api/mix", (MixRequest request) => {
    if (!Colour.TryHex(request.Hex, out var rgb) || request.Total <= 0 || request.Total > 100000 || !double.IsFinite(request.Total)) return Results.BadRequest(new { error = "Enter a valid colour and amount." });
    return Results.Ok(Colour.Mix(rgb, request.Total));
});
app.MapPost("/api/analyse", (AnalysisRequest input) => {
    if (input.Pixels is null || input.Pixels.Length < 3 || input.Pixels.Length > 90000 || input.Pixels.Length % 3 != 0 || input.Pixels.Any(x => x < 0 || x > 255)) return Results.BadRequest(new { error = "No usable image pixels." });
    return Results.Ok(Colour.Analyse(input.Pixels, Math.Clamp(input.Count, 3, 6)));
});
app.MapGet("/api/history", (ClaimsPrincipal user, StudioStore store) => Results.Ok(store.History(user.FindFirstValue(ClaimTypes.NameIdentifier)!))).RequireAuthorization();
app.MapPost("/api/history", (SaveRequest input, ClaimsPrincipal user, StudioStore store) => {
    if (input.Kind is not ("mix" or "palette") || input.Colors is null || input.Colors.Length == 0 || input.Colors.Length > 6 || input.Colors.Any(c => !Colour.TryHex(c, out _)) || (input.Kind == "mix" && input.Colors.Length != 1) || input.Total <= 0 || input.Total > 100000 || !double.IsFinite(input.Total)) return Results.BadRequest(new { error = "Invalid swatch." });
    var title = string.IsNullOrWhiteSpace(input.Title) ? (input.Kind == "mix" ? Colour.Name(input.Colors[0]) : "Image palette") : input.Title.Trim();
    if (title.Length > 100) title = title[..100];
    return Results.Ok(store.Add(user.FindFirstValue(ClaimTypes.NameIdentifier)!, input.Kind, title, input.Colors.Select(c => c.ToUpperInvariant()).ToArray(), input.Total));
}).RequireAuthorization();
app.MapDelete("/api/history/{id}", (string id, ClaimsPrincipal user, StudioStore store) => { store.Delete(user.FindFirstValue(ClaimTypes.NameIdentifier)!, id); return Results.Ok(); }).RequireAuthorization();
app.MapFallbackToFile("index.html"); app.Run();

static async Task SignIn(HttpContext ctx, Account account) {
    var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, account.Id), new Claim(ClaimTypes.Name, account.Name) }, CookieAuthenticationDefaults.AuthenticationScheme);
    await ctx.SignInAsync(new ClaimsPrincipal(identity), new AuthenticationProperties { IsPersistent = true });
}
record Credentials(string? Name, string? Email, string? Password);
record Account(string Id, string Name, string Email, string PasswordHash);
record MixRequest(string Hex, double Total = 100);
record AnalysisRequest(int[] Pixels, int Count = 5);
record SaveRequest(string Kind, string? Title, string[] Colors, double Total = 100);
record Swatch(string Id, string UserId, string Kind, string Title, string[] Colors, double Total, DateTimeOffset Created);
record Database(List<Account> Accounts, List<Swatch> Swatches);
sealed class StudioStore {
    readonly string path; readonly object gate = new(); readonly Database db;
    readonly JsonSerializerOptions options = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    public StudioStore(string path) { this.path = path; db = File.Exists(path) ? JsonSerializer.Deserialize<Database>(File.ReadAllText(path), options) ?? new([], []) : new([], []); }
    void Persist() { var tmp = path + ".tmp"; File.WriteAllText(tmp, JsonSerializer.Serialize(db, options)); File.Move(tmp, path, true); }
    public bool CreateAccount(Account account) { lock (gate) { if (db.Accounts.Any(a => a.Email == account.Email)) return false; db.Accounts.Add(account); Persist(); return true; } }
    public Account? FindAccount(string email) { lock (gate) return db.Accounts.FirstOrDefault(a => a.Email == email); }
    public Swatch[] History(string user) { lock (gate) return db.Swatches.Where(s => s.UserId == user).OrderByDescending(s => s.Created).ToArray(); }
    public Swatch Add(string user, string kind, string title, string[] colors, double total) { lock (gate) { var s = new Swatch(Guid.NewGuid().ToString("N"), user, kind, title, colors, total, DateTimeOffset.UtcNow); db.Swatches.Add(s); Persist(); return s; } }
    public void Delete(string user, string id) { lock (gate) { db.Swatches.RemoveAll(s => s.UserId == user && s.Id == id); Persist(); } }
}

