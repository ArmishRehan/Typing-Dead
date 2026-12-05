# Online saves: setting up Supabase

Without these steps the game still works, as guest-only: progress stays on each device.

## 1. Make the project

1. Make a free project at [supabase.com](https://supabase.com). Pick the region closest to your players.
2. **SQL Editor** → paste all of [`migrations/20261205000000_saves.sql`](migrations/20261205000000_saves.sql) → **Run**.
   (With the Supabase CLI instead: `supabase link`, then `supabase db push`.)
3. **Project Settings → API Keys**: copy the project URL and the **publishable** key (or the legacy `anon` key).

## 2. Connect the game

Make `.env.local` in the project folder (it is not committed):

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_KEY=sb_publishable_...
```

On Vercel: **Settings → Environment Variables**, add the same two, then redeploy.
The publishable key is meant to be public; the database rules are what protect each save.

## 3. Sign-in settings

**Authentication → URL Configuration**

- Site URL: your Vercel address, e.g. `https://typing-dead.vercel.app`
- Redirect URLs: add `https://typing-dead.vercel.app/**`, `http://localhost:5173/**` and `http://localhost:4173/**`.
  Add your phone's address too if you test with `npm run dev:phone` (e.g. `http://192.168.1.20:5173/**`).

**Authentication → Emails → Magic link**: add the code to the email, so a player can type it in.
This also works when the email is opened on another device or in an email app's own browser,
where the link alone cannot finish the sign-in. For example:

```html
<h2>Your Typing Dead sign-in</h2>
<p>Your code: <b>{{ .Token }}</b></p>
<p>Or open this link on the device you are playing on: <a href="{{ .ConfirmationURL }}">sign in</a></p>
```

Supabase's built-in email sender only sends a few emails an hour and is meant for testing. Before you share
the game, set up your own sender under **Authentication → Emails → SMTP** (Resend, Postmark, Brevo and
others have free plans).

## 4. Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com): make a project, then
   **APIs & Services → OAuth consent screen**: app name *Typing Dead*, your support email,
   privacy policy `https://<your site>/privacy.html`. Scopes: only `email`, `profile`, `openid`.
2. **Credentials → Create credentials → OAuth client ID → Web application**.
   Authorised redirect URI: `https://xxxx.supabase.co/auth/v1/callback` (copy it from Supabase, below).
3. In Supabase: **Authentication → Sign In / Providers → Google**: turn it on, paste the client ID and secret.

## 5. Check it

```
SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=<publishable key> SUPABASE_SECRET_KEY=<secret key> npm run check:saves
```

(In PowerShell, set each one first: `$env:SUPABASE_URL="https://..."`, and so on.)
It makes two throwaway players, checks that neither can read or change the other's save, deletes both through
the game's own *Delete account*, and checks they are gone. The secret key can do anything in your project:
keep it on your computer only.

## Good to know

- **Free projects pause** after a week with no activity, and the first save after that fails until you
  restore the project in the dashboard. The game keeps working offline meanwhile and saves online once it is back.
- **The tests** (`npm test`) run this same migration on real Postgres (PGlite) with Supabase's default
  permissions, so a change that lets one player see another's save fails there first.
- **How saves merge:** every device keeps its own copy and syncs it with the online one. Stars, best scores and
  upgrades keep the highest value; settings keep the newest; lifetime counts are kept per device and added up,
  so two devices that played offline never overwrite each other. See `src/save/save.ts`.
