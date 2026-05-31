# WoWS Clan Wars — Supabase

Tableau partage pour suivre la maitrise des navires en Clan Wars.

## 1. Creer Supabase

1. Va sur [supabase.com](https://supabase.com) et cree un projet (gratuit).
2. Ouvre **SQL Editor** > **New query**.
3. Colle tout le contenu de `supabase-schema.sql` et clique **Run**.

## 2. Configurer le site

1. Dans Supabase, va dans **Project Settings** > **API**.
2. Copie :
   - **Project URL**
   - **anon public** key
3. Ouvre `config.js` et remplace :

```js
window.WOWS_CONFIG = {
  supabaseUrl: "https://xxxxx.supabase.co",
  supabaseAnonKey: "eyJhbGciOi...",
  defaultRoomId: "clan-wars-saison-34",
};
```

## 3. Heberger le site

Heberge le dossier sur **Netlify**, **Vercel**, **GitHub Pages** ou n'importe quel hebergeur statique.

Fichiers necessaires :
- `index.html`
- `styles.css`
- `app.js`
- `config.js`

## 4. Utilisation

1. Envoie le lien du site au clan.
2. Chaque joueur coche ses cases.
3. Chaque case est **sauvegardee automatiquement** dans Supabase.
4. Les autres voient les changements en **actualisant la page** (F5).

Lien direct joueur : `https://ton-site.com/?player=Zack`

## Test local

```powershell
.\server.ps1 -Port 8000
```

Puis ouvre `http://localhost:8000`

## Fichiers

- `index.html` — page
- `styles.css` — style
- `app.js` — tableau + Supabase
- `config.js` — tes cles Supabase
- `supabase-schema.sql` — script SQL a lancer une fois
